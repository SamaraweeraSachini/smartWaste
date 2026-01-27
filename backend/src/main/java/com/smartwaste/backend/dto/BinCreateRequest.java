package com.smartwaste.backend.dto;

import com.smartwaste.backend.entity.BinType;
import jakarta.validation.constraints.*;
import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class BinCreateRequest {

    @NotBlank
    private String code;

    @NotNull
    private Double latitude;

    @NotNull
    private Double longitude;

    @NotBlank
    private String zone;

    @NotNull
    @Min(10)
    private Integer capacityLiters;

    @NotNull
    private BinType type;

    // optional (default true in service if null)
    private Boolean enabled;
}