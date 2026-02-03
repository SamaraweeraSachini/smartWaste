package com.smartwaste.backend.dto;

import com.smartwaste.backend.entity.BinStatus;
import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RouteStopResponse {

    private Integer sequence;

    private Long binId;
    private String binCode;
    private String zone;

    private Double lat;
    private Double lng;

    private Integer fillLevel;
    private Boolean overflow;
    private BinStatus status;

    private Double distanceFromPrevKm;
}
