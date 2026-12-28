package com.ultron.phone

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class BikeTelemetryMathTest {
    @Test
    fun idleSpeedShowsNeutralAndIdleRpm() {
        val r = BikeTelemetryMath.compute(0f, BikeTelemetryMath.EngineProfile.COMMUTER)
        assertEquals("N", r.gear)
        assertEquals(1250, r.rpm)
        assertFalse(r.redline)
    }

    @Test
    fun highwaySpeedShiftsThroughGearsAndTriggersRedlineAtTopSpeed() {
        val mid = BikeTelemetryMath.compute(60f, BikeTelemetryMath.EngineProfile.COMMUTER)
        assertEquals("3", mid.gear)
        assertTrue(mid.rpm > 3500)

        val top = BikeTelemetryMath.compute(125f, BikeTelemetryMath.EngineProfile.COMMUTER)
        assertEquals("5", top.gear)
        assertTrue(top.redline)
    }
}
