package com.smartwaste.backend.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class BinSensorUpdateRequest {

    @NotNull
    @Min(0)
    @Max(200)
    private Integer fillLevel;
}