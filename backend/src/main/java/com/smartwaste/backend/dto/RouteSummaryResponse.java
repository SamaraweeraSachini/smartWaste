package com.smartwaste.backend.dto;

import com.smartwaste.backend.entity.RouteStatus;
import lombok.*;

import java.time.Instant;
import java.time.LocalDate;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RouteSummaryResponse {

    private Long id;
    private LocalDate routeDate;
    private RouteStatus status;

    private Integer threshold;
    private Integer cooldownHours;

    private Double startLat;
    private Double startLng;

    private Integer totalStops;
    private Double estimatedDistanceKm;
    private Integer estimatedTimeMin;

    private Instant createdAt;
}
