package com.smartwaste.backend.entity;

import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "route_stop")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RouteStop {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // Which route this stop belongs to
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "route_id", nullable = false)
    private Route route;

    // Which bin is being visited
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "bin_id", nullable = false)
    private Bin bin;

    // Order in the route (0,1,2,...)
    @Column(nullable = false)
    private Integer sequence;

    // Distance from previous point (km)
    @Column(nullable = false)
    private Double distanceFromPrevKm;

    // Snapshot fields (so route keeps meaning even if bin changes later)
    @Column(nullable = false)
    private String binCode;

    @Column(nullable = false)
    private String zone;

    @Column(nullable = false)
    private Double lat;

    @Column(nullable = false)
    private Double lng;

    @Column(nullable = false)
    private Integer fillLevel;

    @Column(nullable = false)
    private Boolean overflow;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private BinStatus status;
}
