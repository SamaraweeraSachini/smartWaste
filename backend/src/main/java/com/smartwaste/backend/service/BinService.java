package com.smartwaste.backend.service;

import com.smartwaste.backend.dto.*;
import com.smartwaste.backend.entity.*;
import com.smartwaste.backend.repository.BinRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

@Service
@RequiredArgsConstructor
public class BinService {

    private final BinRepository binRepository;

    private static final int NEAR_FULL_THRESHOLD = 70;
    private static final int FULL_THRESHOLD = 90;
    private static final int OVERFLOW_THRESHOLD = 100;
    private static final Duration STALE_AFTER = Duration.ofHours(6);

    public List<BinResponse> getAll() {
        return binRepository.findAll().stream().map(this::toResponse).toList();
    }

    public BinResponse getOne(Long id) {
        Bin bin = binRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Bin not found"));
        return toResponse(bin);
    }

    public BinResponse create(BinCreateRequest req) {
        Bin bin = Bin.builder()
                .code(req.getCode())
                .latitude(req.getLatitude())
                .longitude(req.getLongitude())
                .zone(req.getZone())
                .capacityLiters(req.getCapacityLiters())
                .type(req.getType())
                .enabled(req.getEnabled() != null ? req.getEnabled() : true)
                .simPaused(false)
                .fillLevel(0)
                .overflow(false)
                .status(BinStatus.NORMAL)
                .build();

        Bin saved = binRepository.save(bin);
        return toResponse(saved);
    }

    public BinResponse update(Long id, BinUpdateRequest req) {
        Bin bin = binRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Bin not found"));

        bin.setCode(req.getCode());
        bin.setLatitude(req.getLatitude());
        bin.setLongitude(req.getLongitude());
        bin.setZone(req.getZone());
        bin.setCapacityLiters(req.getCapacityLiters());
        bin.setType(req.getType());
        bin.setEnabled(req.getEnabled());

        Bin saved = binRepository.save(bin);
        return toResponse(saved);
    }

    public BinResponse setEnabled(Long id, boolean value) {
        Bin bin = binRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Bin not found"));
        bin.setEnabled(value);
        Bin saved = binRepository.save(bin);
        return toResponse(saved);
    }

    public BinResponse setOverflow(Long id, boolean value) {
        Bin bin = binRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Bin not found"));

        bin.setOverflow(value);
        if (value) {
            bin.setStatus(BinStatus.OVERFLOW);
            bin.setLastOverflowAt(Instant.now());
        } else {
            recomputeStatus(bin);
        }

        Bin saved = binRepository.save(bin);
        return toResponse(saved);
    }

    // ✅ STEP 4: Pause/Resume simulator per bin
    public BinResponse setSimPaused(Long id, boolean value) {
        Bin bin = binRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Bin not found"));

        bin.setSimPaused(value);
        Bin saved = binRepository.save(bin);
        return toResponse(saved);
    }

    // ✅ Sensor update (IoT/simulator)
    public BinResponse applySensorUpdate(Long id, BinSensorUpdateRequest req) {
        Bin bin = binRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Bin not found"));

        // ✅ STEP 4 RULE: if paused, ignore sensor updates
        if (Boolean.TRUE.equals(bin.getSimPaused())) {
            return toResponse(bin);
        }

        int fill = req.getFillLevel();
        bin.setFillLevel(fill);
        bin.setLastSensorAt(Instant.now());

        if (fill >= OVERFLOW_THRESHOLD) {
            bin.setOverflow(true);
            bin.setStatus(BinStatus.OVERFLOW);
            bin.setLastOverflowAt(Instant.now());
        } else {
            bin.setOverflow(false);
            recomputeStatus(bin);
        }

        Bin saved = binRepository.save(bin);
        return toResponse(saved);
    }

    // ---------- Helpers ----------

    private void recomputeStatus(Bin bin) {
        if (bin.getLastSensorAt() == null) {
            bin.setStatus(BinStatus.STALE);
            return;
        }

        Instant now = Instant.now();
        if (bin.getLastSensorAt().isBefore(now.minus(STALE_AFTER))) {
            bin.setStatus(BinStatus.STALE);
            return;
        }

        int fill = bin.getFillLevel() != null ? bin.getFillLevel() : 0;

        if (fill >= OVERFLOW_THRESHOLD) {
            bin.setStatus(BinStatus.OVERFLOW);
        } else if (fill >= FULL_THRESHOLD) {
            bin.setStatus(BinStatus.FULL);
        } else if (fill >= NEAR_FULL_THRESHOLD) {
            bin.setStatus(BinStatus.NEAR_FULL);
        } else {
            bin.setStatus(BinStatus.NORMAL);
        }
    }

    private BinResponse toResponse(Bin b) {
        if (b.getStatus() != BinStatus.OVERFLOW) {
            recomputeStatus(b);
        }

        return BinResponse.builder()
                .id(b.getId())
                .code(b.getCode())
                .latitude(b.getLatitude())
                .longitude(b.getLongitude())
                .zone(b.getZone())
                .capacityLiters(b.getCapacityLiters())
                .type(b.getType())
                .enabled(b.getEnabled())
                .simPaused(b.getSimPaused())
                .fillLevel(b.getFillLevel())
                .overflow(b.getOverflow())
                .lastSensorAt(b.getLastSensorAt())
                .lastCollectedAt(b.getLastCollectedAt())
                .lastOverflowAt(b.getLastOverflowAt())
                .status(b.getStatus())
                .build();
    }
}