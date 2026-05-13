-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "DeviceType" AS ENUM ('SIMULATOR', 'ESP32', 'RASPBERRY_PI');

-- CreateEnum
CREATE TYPE "DeviceStatus" AS ENUM ('ONLINE', 'OFFLINE', 'DEGRADED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "ReadingSource" AS ENUM ('SIMULATED', 'RAW', 'EDGE_PROCESSED', 'MANUAL');

-- CreateEnum
CREATE TYPE "AlertSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "AlertType" AS ENUM ('THRESHOLD', 'ANOMALY', 'STATUS', 'SYSTEM');

-- CreateTable
CREATE TABLE "devices" (
    "id" UUID NOT NULL,
    "device_code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "device_type" "DeviceType" NOT NULL,
    "status" "DeviceStatus" NOT NULL DEFAULT 'UNKNOWN',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sensor_types" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "min_threshold" DECIMAL(10,2),
    "max_threshold" DECIMAL(10,2),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "sensor_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "device_sensor_configs" (
    "id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "sensor_type_id" UUID NOT NULL,
    "min_threshold" DECIMAL(10,2),
    "max_threshold" DECIMAL(10,2),
    "sampling_interval_sec" INTEGER,
    "alerts_enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "device_sensor_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "readings" (
    "id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "sensor_type_id" UUID NOT NULL,
    "value" DECIMAL(10,2) NOT NULL,
    "is_anomaly" BOOLEAN NOT NULL DEFAULT false,
    "source" "ReadingSource" NOT NULL,
    "recorded_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "readings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alerts" (
    "id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "sensor_type_id" UUID,
    "reading_id" UUID,
    "severity" "AlertSeverity" NOT NULL,
    "alert_type" "AlertType" NOT NULL,
    "message" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMPTZ(6),

    CONSTRAINT "alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "device_last_state" (
    "device_id" UUID NOT NULL,
    "last_seen_at" TIMESTAMPTZ(6) NOT NULL,
    "temperature" DECIMAL(10,2),
    "humidity" DECIMAL(10,2),
    "light" DECIMAL(10,2),
    "air_quality" DECIMAL(10,2),
    "status" "DeviceStatus" NOT NULL DEFAULT 'UNKNOWN',
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "device_last_state_pkey" PRIMARY KEY ("device_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "devices_device_code_key" ON "devices"("device_code");

-- CreateIndex
CREATE INDEX "devices_status_idx" ON "devices"("status");

-- CreateIndex
CREATE UNIQUE INDEX "sensor_types_code_key" ON "sensor_types"("code");

-- CreateIndex
CREATE INDEX "device_sensor_configs_device_id_idx" ON "device_sensor_configs"("device_id");

-- CreateIndex
CREATE INDEX "device_sensor_configs_sensor_type_id_idx" ON "device_sensor_configs"("sensor_type_id");

-- CreateIndex
CREATE UNIQUE INDEX "device_sensor_configs_device_id_sensor_type_id_key" ON "device_sensor_configs"("device_id", "sensor_type_id");

-- CreateIndex
CREATE INDEX "readings_device_id_recorded_at_idx" ON "readings"("device_id", "recorded_at");

-- CreateIndex
CREATE INDEX "readings_sensor_type_id_recorded_at_idx" ON "readings"("sensor_type_id", "recorded_at");

-- CreateIndex
CREATE INDEX "readings_device_id_sensor_type_id_recorded_at_idx" ON "readings"("device_id", "sensor_type_id", "recorded_at");

-- CreateIndex
CREATE INDEX "alerts_device_id_created_at_idx" ON "alerts"("device_id", "created_at");

-- CreateIndex
CREATE INDEX "alerts_is_active_severity_idx" ON "alerts"("is_active", "severity");

-- CreateIndex
CREATE INDEX "device_last_state_last_seen_at_idx" ON "device_last_state"("last_seen_at");

-- AddForeignKey
ALTER TABLE "device_sensor_configs" ADD CONSTRAINT "device_sensor_configs_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "device_sensor_configs" ADD CONSTRAINT "device_sensor_configs_sensor_type_id_fkey" FOREIGN KEY ("sensor_type_id") REFERENCES "sensor_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "readings" ADD CONSTRAINT "readings_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "readings" ADD CONSTRAINT "readings_sensor_type_id_fkey" FOREIGN KEY ("sensor_type_id") REFERENCES "sensor_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_sensor_type_id_fkey" FOREIGN KEY ("sensor_type_id") REFERENCES "sensor_types"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_reading_id_fkey" FOREIGN KEY ("reading_id") REFERENCES "readings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "device_last_state" ADD CONSTRAINT "device_last_state_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;