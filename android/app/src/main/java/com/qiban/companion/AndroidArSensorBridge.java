package com.qiban.companion;

import android.hardware.Sensor;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Handler;
import android.os.HandlerThread;

/**
 * Thin Android HandlerThread + SensorManager adapter for {@link ArSensorPipeline}.
 * Each start/resume allocates a fresh HandlerThread ("qiban-ar-sensor") and registers
 * rotation/light sensors with its background Handler; pause/stop/close unregisters
 * listeners first, quits the thread safely, and drops all thread/handler references.
 */
final class AndroidArSensorBridge implements AutoCloseable {
    private final SensorManager sensorManager;
    private final Sensor rotationSensor;
    private final Sensor lightSensor;
    private final SensorEventListener listener;
    private final ArSensorPipeline pipeline;

    AndroidArSensorBridge(
            SensorManager sensorManager,
            Sensor rotationSensor,
            Sensor lightSensor,
            SensorEventListener listener,
            ArSensorPipeline.FrameSink frameSink
    ) {
        this.sensorManager = sensorManager;
        this.rotationSensor = rotationSensor;
        this.lightSensor = lightSensor;
        this.listener = listener;
        this.pipeline = new ArSensorPipeline(this::createThreadHandle, frameSink);
    }

    private ArSensorPipeline.SensorThreadHandle createThreadHandle() {
        HandlerThread thread = new HandlerThread("qiban-ar-sensor");
        thread.start();
        Handler handler = new Handler(thread.getLooper());
        return new ArSensorPipeline.SensorThreadHandle() {
            @Override
            public void registerSensors() {
                if (sensorManager == null) {
                    return;
                }
                if (rotationSensor != null) {
                    sensorManager.registerListener(listener, rotationSensor, SensorManager.SENSOR_DELAY_GAME, handler);
                }
                if (lightSensor != null) {
                    sensorManager.registerListener(listener, lightSensor, SensorManager.SENSOR_DELAY_UI, handler);
                }
            }

            @Override
            public void unregisterSensors() {
                if (sensorManager != null) {
                    sensorManager.unregisterListener(listener);
                }
            }

            @Override
            public void post(Runnable task) {
                if (thread.isAlive()) {
                    handler.post(task);
                }
            }

            @Override
            public void postDelayed(Runnable task, long delayMs) {
                if (thread.isAlive()) {
                    handler.postDelayed(task, delayMs);
                }
            }

            @Override
            public void removeCallbacks(Runnable task) {
                handler.removeCallbacks(task);
            }

            @Override
            public void quitSafely() {
                thread.quitSafely();
            }
        };
    }

    boolean start(Runnable frameProducer, long fallbackTickMs) {
        return pipeline.start(frameProducer, fallbackTickMs);
    }

    void postToSensorThread(Runnable task) {
        pipeline.postToSensorThread(task);
    }

    boolean shouldBuildFrame(boolean force) {
        return pipeline.shouldBuildFrame(force);
    }

    void submitFrame(String script) {
        pipeline.submitFrame(script);
    }

    void stop() {
        pipeline.stop();
    }

    @Override
    public void close() {
        pipeline.close();
    }
}
