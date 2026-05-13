#include <DHT.h>

#define DHTPIN 2
#define DHTTYPE DHT22

static const unsigned long SAMPLE_INTERVAL_MS = 5000;

DHT dht(DHTPIN, DHTTYPE);
unsigned long lastSampleAt = 0;

void setup() {
  Serial.begin(115200);
  dht.begin();
}

void loop() {
  if (millis() - lastSampleAt < SAMPLE_INTERVAL_MS) {
    return;
  }

  lastSampleAt = millis();

  float humidity = dht.readHumidity();
  float temperature = dht.readTemperature();

  if (isnan(humidity) || isnan(temperature)) {
    Serial.println("{\"error\":\"dht_read_failed\"}");
    return;
  }

  Serial.print("{\"temperature\":");
  Serial.print(temperature, 2);
  Serial.print(",\"humidity\":");
  Serial.print(humidity, 2);
  Serial.println("}");
}