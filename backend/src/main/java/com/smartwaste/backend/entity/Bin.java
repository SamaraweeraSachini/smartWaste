package com.smartwaste.backend.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

@Entity
@Table(name = "bin")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Bin {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String code;

    @Column(nullable = false)
    private Double latitude;

    @Column(nullable = false)
    private Double longitude;

    @Column(nullable = false)
    private String zone;

    // ✅ D2: bin capacity (liters)
    // Used for truck capacity calculation: capacityLiters * fillLevel %
    @Builder.Default
    @Column(name = "capacity_liters", nullable = false)
    private Integer capacityLiters = 120;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private BinType type;

    @Builder.Default
    @Column(nullable = false)
    private Boolean enabled = true;

    // ✅ simulator pause per bin
    @Builder.Default
    @Column(nullable = false)
    private Boolean simPaused = false;

    // Live sensor fields
    @Builder.Default
    @Column(nullable = false)
    private Integer fillLevel = 0;

    @Builder.Default
    @Column(nullable = false)
    private Boolean overflow = false;

    private Instant lastSensorAt;
    private Instant lastCollectedAt;
    private Instant lastOverflowAt;

    // ✅ when bin became FULL (used to prioritize stuck-full bins)
    private Instant lastBecameFullAt;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private BinStatus status = BinStatus.NORMAL;
}
