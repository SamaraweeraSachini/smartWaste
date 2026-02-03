package com.smartwaste.backend.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDate;

@Getter
@Setter
public class RouteGenerateRequest {

    private LocalDate date;

    @Min(0)
    @Max(100)
    private Integer threshold;

    private Boolean includeOverflow;
    private Boolean excludeDisabled;

    @Min(0)
    @Max(168)
    private Integer cooldownHours;

    private Boolean excludeStale;

    private Double startLat;
    private Double startLng;

    @Min(1)
    @Max(500)
    private Integer maxStops;

    // ✅ D2: optional capacity limit for each route (liters)
    // If null -> capacity not applied
    @Min(1)
    @Max(200000)
    private Integer truckCapacityLiters;
}
