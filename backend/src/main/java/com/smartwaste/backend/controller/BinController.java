package com.smartwaste.backend.controller;

import com.smartwaste.backend.dto.*;
import com.smartwaste.backend.service.BinService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/bins")
@RequiredArgsConstructor
public class BinController {

    private final BinService binService;

    @GetMapping
    public List<BinResponse> getAll() {
        return binService.getAll();
    }

    @GetMapping("/{id}")
    public BinResponse getOne(@PathVariable Long id) {
        return binService.getOne(id);
    }

    @PostMapping
    public ResponseEntity<BinResponse> create(@Valid @RequestBody BinCreateRequest req) {
        return ResponseEntity.ok(binService.create(req));
    }

    @PutMapping("/{id}")
    public BinResponse update(@PathVariable Long id, @Valid @RequestBody BinUpdateRequest req) {
        return binService.update(id, req);
    }

    @PatchMapping("/{id}/enabled")
    public BinResponse setEnabled(@PathVariable Long id, @RequestParam boolean value) {
        return binService.setEnabled(id, value);
    }

    @PatchMapping("/{id}/sensor")
    public BinResponse sensorUpdate(@PathVariable Long id, @Valid @RequestBody BinSensorUpdateRequest req) {
        return binService.applySensorUpdate(id, req);
    }

    @PatchMapping("/{id}/overflow")
    public BinResponse setOverflow(@PathVariable Long id, @RequestParam boolean value) {
        return binService.setOverflow(id, value);
    }

    // ✅ STEP 4
    @PatchMapping("/{id}/sim-paused")
    public BinResponse setSimPaused(@PathVariable Long id, @RequestParam boolean value) {
        return binService.setSimPaused(id, value);
    }
}