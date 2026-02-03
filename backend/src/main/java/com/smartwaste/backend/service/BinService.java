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

    // keep your existing value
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
                .lastBecameFullAt(null)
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
            // if it becomes overflow, it is not "just full" anymore
            bin.setLastBecameFullAt(null);
        } else {
            recomputeStatusAndTimestamps(bin);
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
            bin.setLastBecameFullAt(null);
        } else {
            bin.setOverflow(false);
            recomputeStatusAndTimestamps(bin);
        }

        Bin saved = binRepository.save(bin);
        return toResponse(saved);
    }

    // ---------- Helpers ----------

    // pure status computation (no side effects)
    private BinStatus computeStatusOnly(Bin bin) {
        if (bin.getLastSensorAt() == null) {
            return BinStatus.STALE;
        }

        Instant now = Instant.now();
        if (bin.getLastSensorAt().isBefore(now.minus(STALE_AFTER))) {
            return BinStatus.STALE;
        }

        int fill = bin.getFillLevel() != null ? bin.getFillLevel() : 0;

        if (fill >= OVERFLOW_THRESHOLD) {
            return BinStatus.OVERFLOW;
        } else if (fill >= FULL_THRESHOLD) {
            return BinStatus.FULL;
        } else if (fill >= NEAR_FULL_THRESHOLD) {
            return BinStatus.NEAR_FULL;
        } else {
            return BinStatus.NORMAL;
        }
    }

    // recompute status + maintain lastBecameFullAt correctly
    private void recomputeStatusAndTimestamps(Bin bin) {
        BinStatus prev = bin.getStatus();
        BinStatus next = computeStatusOnly(bin);

        // entering FULL
        if (next == BinStatus.FULL) {
            if (bin.getLastBecameFullAt() == null) {
                // best guess = time of latest sensor
                bin.setLastBecameFullAt(bin.getLastSensorAt() != null ? bin.getLastSensorAt() : Instant.now());
            }
        } else {
            // leaving FULL
            if (prev == BinStatus.FULL) {
                bin.setLastBecameFullAt(null);
            }
        }

        bin.setStatus(next);

        // if overflow flag is false but status would be overflow, keep consistent
        if (next == BinStatus.OVERFLOW) {
            bin.setOverflow(true);
            if (bin.getLastOverflowAt() == null) bin.setLastOverflowAt(Instant.now());
        }
    }

    private BinResponse toResponse(Bin b) {
        // compute status for view without mutating DB-side timestamps
        BinStatus viewStatus = b.getStatus();
        if (b.getStatus() != BinStatus.OVERFLOW) {
            viewStatus = computeStatusOnly(b);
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
                .lastBecameFullAt(b.getLastBecameFullAt())
                .status(viewStatus)
                .build();
    }
}
