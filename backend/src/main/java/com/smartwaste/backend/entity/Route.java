package com.smartwaste.backend.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "route_job")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Route {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private LocalDate routeDate;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    @Builder.Default
    private RouteStatus status = RouteStatus.PLANNED;

    // config used to generate
    @Column(nullable = false)
    private Integer threshold;

    @Column(nullable = false)
    private Integer cooldownHours;

    @Column(nullable = false)
    private Double startLat;

    @Column(nullable = false)
    private Double startLng;

    // ✅ config flags (needed for excluded reasons later)
    @Column(nullable = false)
    @Builder.Default
    private Boolean includeOverflow = true;

    @Column(nullable = false)
    @Builder.Default
    private Boolean excludeDisabled = true;

    @Column(nullable = false)
    @Builder.Default
    private Boolean excludeStale = true;

    @Column(nullable = false)
    @Builder.Default
    private Integer maxStops = 50;

    // ✅ E) driver assignment (no Driver entity required)
    @Column(name = "assigned_driver_id")
    private Long assignedDriverId;

    // ✅ D2) store capacity config on route (optional, but helpful)
    @Column(name = "truck_capacity_liters")
    private Integer truckCapacityLiters;

    // summary metrics
    @Column(nullable = false)
    private Integer totalStops;

    @Column(nullable = false)
    private Double estimatedDistanceKm;

    @Column(nullable = false)
    private Integer estimatedTimeMin;

    @Column(nullable = false)
    @Builder.Default
    private Instant createdAt = Instant.now();
}
