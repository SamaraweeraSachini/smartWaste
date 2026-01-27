package com.smartwaste.backend.config;

import org.springframework.context.annotation.Configuration;

import java.time.Duration;

@Configuration
public class BinRulesConfig {

    // You can change these anytime
    public int nearFullThreshold() { return 70; }   // 70 - 89
    public int fullThreshold() { return 90; }       // 90 - 99
    public int overflowThreshold() { return 100; }  // 100+

    // If no sensor ping within this time => STALE
    public Duration staleAfter() { return Duration.ofHours(6); }
}