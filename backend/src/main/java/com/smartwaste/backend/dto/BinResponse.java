package com.smartwaste.backend.dto;

import com.smartwaste.backend.entity.BinStatus;
import com.smartwaste.backend.entity.BinType;
import lombok.*;

import java.time.Instant;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class BinResponse {

    private Long id;
    private String code;
    private Double latitude;
    private Double longitude;
    private String zone;
    private Integer capacityLiters;
    private BinType type;

    private Boolean enabled;

    // ✅ STEP 4
    private Boolean simPaused;

    private Integer fillLevel;
    private Boolean overflow;

    private Instant lastSensorAt;
    private Instant lastCollectedAt;
    private Instant lastOverflowAt;

    // ✅ STEP 7
    private Instant lastBecameFullAt;

    private BinStatus status;
}
