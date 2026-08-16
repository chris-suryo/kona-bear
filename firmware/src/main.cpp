// kona-bear — slice 1: raw accelerometer capture over serial.
//
// Purpose: this is a CALIBRATION INSTRUMENT, not a smoke test. Its output is
// the dataset used to pick the rest/light/active thresholds that the activity
// score is built on. It therefore logs raw, unfiltered, fixed-rate samples as
// CSV rather than pre-cooked "activity" values.
//
// Hardware: Seeed XIAO ESP32C3 + MPU6050 (or clone) over I2C.
//   XIAO 3V3 -> MPU VCC
//   XIAO GND -> MPU GND
//   XIAO D4  -> MPU SDA   (GPIO6)
//   XIAO D5  -> MPU SCL   (GPIO7)
//   MPU AD0 left floating or tied GND -> address 0x68. Tied 3V3 -> 0x69.
//
// This sketch makes no attempt to be power-efficient. It holds the MCU awake
// at full tilt, which is exactly what the shipping firmware must NOT do; the
// duty-cycled sampler comes later. Running this off battery will flatten a
// cell in well under a day.

#include <Arduino.h>
#include <Wire.h>

// ---------------------------------------------------------------------------
// Wiring / bus
// ---------------------------------------------------------------------------

static const int PIN_SDA = 6;  // GPIO6 == D4 on XIAO ESP32C3 silkscreen
static const int PIN_SCL = 7;  // GPIO7 == D5 on XIAO ESP32C3 silkscreen

static const uint32_t I2C_HZ = 400000;  // MPU6050 supports 400kHz fast mode

// AD0 low / floating. The alternate address is tried automatically at boot.
static const uint8_t MPU_ADDR_PRIMARY = 0x68;
static const uint8_t MPU_ADDR_ALT = 0x69;

// ---------------------------------------------------------------------------
// MPU6050 registers (datasheet RM-MPU-6000A-00 rev 4.2, section 3)
// ---------------------------------------------------------------------------

static const uint8_t REG_SMPLRT_DIV = 0x19;
static const uint8_t REG_CONFIG = 0x1A;
static const uint8_t REG_GYRO_CONFIG = 0x1B;
static const uint8_t REG_ACCEL_CONFIG = 0x1C;
static const uint8_t REG_ACCEL_XOUT_H = 0x3B;
static const uint8_t REG_PWR_MGMT_1 = 0x6B;
static const uint8_t REG_PWR_MGMT_2 = 0x6C;
static const uint8_t REG_WHO_AM_I = 0x75;

// ---------------------------------------------------------------------------
// Capture configuration
// ---------------------------------------------------------------------------

// +/-8g. Chosen over +/-2g deliberately: a dog shaking off water or landing a
// jump will clip a 2g range repeatedly, and clipped samples destroy the
// variance metric the score depends on. The resolution given up is free —
// at +/-8g one LSB is ~0.24mg, well below the MPU6050's own ~4mg RMS noise
// floor at this bandwidth, so noise dominates either way.
static const uint8_t ACCEL_FS_SEL = 2;      // 0=2g 1=4g 2=8g 3=16g
static const uint16_t ACCEL_LSB_PER_G = 4096;  // for FS_SEL=2

// 50 Hz. Captures dog gait (~2-4 Hz) and shake (~4-8 Hz) with headroom, and
// matches the burst rate the duty-cycled production sampler will use, so the
// thresholds derived from this data transfer directly.
static const uint16_t SAMPLE_HZ = 50;
static const uint32_t SAMPLE_PERIOD_US = 1000000UL / SAMPLE_HZ;

// DLPF setting 3 => accel bandwidth 44 Hz, and fixes the internal sample rate
// at 1 kHz, which is what SMPLRT_DIV divides down.
static const uint8_t DLPF_CFG = 3;
static const uint8_t SMPLRT_DIV = (1000 / SAMPLE_HZ) - 1;  // 1000/50 - 1 = 19

// ---------------------------------------------------------------------------

static uint8_t g_addr = MPU_ADDR_PRIMARY;

static bool writeReg(uint8_t reg, uint8_t val) {
  Wire.beginTransmission(g_addr);
  Wire.write(reg);
  Wire.write(val);
  return Wire.endTransmission() == 0;
}

// Returns false on bus error; value is only meaningful when true.
static bool readRegs(uint8_t reg, uint8_t *buf, uint8_t len) {
  Wire.beginTransmission(g_addr);
  Wire.write(reg);
  if (Wire.endTransmission(false) != 0) {  // repeated start, keep the bus
    return false;
  }
  if (Wire.requestFrom((int)g_addr, (int)len) != len) {
    return false;
  }
  for (uint8_t i = 0; i < len; i++) {
    buf[i] = Wire.read();
  }
  return true;
}

static bool probeAddress(uint8_t addr) {
  Wire.beginTransmission(addr);
  return Wire.endTransmission() == 0;
}

// The counterfeit-part situation on these modules is bad enough that this is
// worth reporting rather than asserting on. Genuine MPU6050 answers 0x68;
// MPU6500 answers 0x70, MPU9250 0x71, and various relabelled clones answer
// something else entirely while remaining register-compatible for our
// purposes. We log what we found and carry on.
static const char *describeWhoAmI(uint8_t id) {
  switch (id) {
    case 0x68: return "MPU6050 (genuine)";
    case 0x70: return "MPU6500 clone";
    case 0x71: return "MPU9250 clone";
    case 0x72: return "MPU6880/clone";
    case 0x73: return "MPU9255 clone";
    case 0x75: return "ICM-20689 clone";
    case 0x98: return "relabelled clone";
    default:   return "UNKNOWN — register map may differ";
  }
}

static void haltWithError(const char *msg) {
  for (;;) {
    Serial.print("# FATAL: ");
    Serial.println(msg);
    Serial.println("# check wiring: 3V3, GND, SDA=D4/GPIO6, SCL=D5/GPIO7");
    delay(2000);
  }
}

void setup() {
  Serial.begin(115200);

  // The C3's native USB CDC enumerates after boot; without this the first
  // several lines — including the WHO_AM_I report — are lost to the void.
  uint32_t waited = 0;
  while (!Serial && waited < 3000) {
    delay(10);
    waited += 10;
  }
  delay(200);

  Serial.println();
  Serial.println("# kona-bear slice 1 — raw accelerometer capture");

  Wire.begin(PIN_SDA, PIN_SCL, I2C_HZ);

  if (!probeAddress(MPU_ADDR_PRIMARY)) {
    if (probeAddress(MPU_ADDR_ALT)) {
      g_addr = MPU_ADDR_ALT;
      Serial.println("# note: found device at 0x69 (AD0 pulled high)");
    } else {
      haltWithError("no I2C device at 0x68 or 0x69");
    }
  }

  uint8_t who = 0;
  if (!readRegs(REG_WHO_AM_I, &who, 1)) {
    haltWithError("WHO_AM_I read failed");
  }
  Serial.print("# device 0x");
  Serial.print(g_addr, HEX);
  Serial.print(" WHO_AM_I=0x");
  Serial.print(who, HEX);
  Serial.print(" -> ");
  Serial.println(describeWhoAmI(who));

  // Wake from the power-on sleep state and select the gyro X PLL as the clock
  // source. The internal 8MHz oscillator drifts enough to smear the sample
  // timing over a long capture; the PLL is the datasheet's own recommendation.
  if (!writeReg(REG_PWR_MGMT_1, 0x01)) {
    haltWithError("could not wake device (PWR_MGMT_1)");
  }
  delay(100);  // PLL needs a moment to lock

  // Keep all axes of both sensors enabled. The gyro is not used by the
  // activity score, but its PLL is our clock source, so it cannot be gated
  // off here. Power-gating it is a problem for the duty-cycled sampler.
  writeReg(REG_PWR_MGMT_2, 0x00);

  writeReg(REG_CONFIG, DLPF_CFG);
  writeReg(REG_SMPLRT_DIV, SMPLRT_DIV);
  writeReg(REG_GYRO_CONFIG, 0x00);                   // +/-250 dps, unused
  writeReg(REG_ACCEL_CONFIG, (uint8_t)(ACCEL_FS_SEL << 3));

  // Read the config back — a clone that silently ignores a write will
  // otherwise produce data at the wrong scale and quietly poison the
  // threshold calibration.
  uint8_t verify = 0xFF;
  if (!readRegs(REG_ACCEL_CONFIG, &verify, 1) ||
      ((verify >> 3) & 0x03) != ACCEL_FS_SEL) {
    haltWithError("ACCEL_CONFIG did not read back as written");
  }

  Serial.print("# range=+/-8g lsb_per_g=");
  Serial.print(ACCEL_LSB_PER_G);
  Serial.print(" rate=");
  Serial.print(SAMPLE_HZ);
  Serial.println("Hz dlpf_bw=44Hz");
  Serial.println("# raw counts, not scaled. g = count / lsb_per_g");
  Serial.println("# capture to a file and keep the '#' lines with it.");

  // CSV header. Everything above is comment-prefixed so a parser can skip it.
  Serial.println("t_ms,ax,ay,az,temp_raw");
}

void loop() {
  static uint32_t next_us = 0;
  static bool primed = false;

  if (!primed) {
    next_us = micros();
    primed = true;
  }

  // Fixed-rate gate. Advancing by a constant period rather than resetting to
  // "now" keeps the average rate exact even when a read runs long; unsigned
  // subtraction handles the ~71 minute micros() rollover correctly.
  if ((int32_t)(micros() - next_us) < 0) {
    return;
  }
  next_us += SAMPLE_PERIOD_US;

  // Accel X/Y/Z then temperature — 8 contiguous bytes from ACCEL_XOUT_H, one
  // burst read so all axes come from the same sample instant.
  uint8_t buf[8];
  if (!readRegs(REG_ACCEL_XOUT_H, buf, sizeof(buf))) {
    Serial.println("# read error");
    return;
  }

  int16_t ax = (int16_t)((buf[0] << 8) | buf[1]);
  int16_t ay = (int16_t)((buf[2] << 8) | buf[3]);
  int16_t az = (int16_t)((buf[4] << 8) | buf[5]);
  int16_t temp = (int16_t)((buf[6] << 8) | buf[7]);

  // Hand-built line: String concatenation here allocates per sample and shows
  // up as jitter in the timestamps at 50Hz.
  char line[48];
  snprintf(line, sizeof(line), "%lu,%d,%d,%d,%d",
           (unsigned long)millis(), ax, ay, az, temp);
  Serial.println(line);
}
