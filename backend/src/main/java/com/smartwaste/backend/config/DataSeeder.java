package com.smartwaste.backend.config;

import com.smartwaste.backend.entity.Bin;
import com.smartwaste.backend.entity.BinType;
import com.smartwaste.backend.repository.BinRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
@RequiredArgsConstructor
public class DataSeeder {

    private final BinRepository binRepository;

    @Bean
    public CommandLineRunner seedBins() {
        return args -> {
            if (binRepository.count() > 0) return;

            binRepository.save(Bin.builder()
                    .code("BIN-001")
                    .latitude(6.9271)     // Colombo-ish sample points
                    .longitude(79.8612)
                    .zone("Ward A")
                    .capacityLiters(120)
                    .type(BinType.GENERAL)
                    .build());

            binRepository.save(Bin.builder()
                    .code("BIN-002")
                    .latitude(6.9284)
                    .longitude(79.8640)
                    .zone("Ward A")
                    .capacityLiters(240)
                    .type(BinType.RECYCLING)
                    .build());

            binRepository.save(Bin.builder()
                    .code("BIN-003")
                    .latitude(6.9255)
                    .longitude(79.8586)
                    .zone("Ward B")
                    .capacityLiters(120)
                    .type(BinType.ORGANIC)
                    .build());
        };
    }
}