package com.smartwaste.backend.controller;

import com.smartwaste.backend.dto.*;
import com.smartwaste.backend.entity.RouteStatus;
import com.smartwaste.backend.service.RouteService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/routes")
@RequiredArgsConstructor
public class RouteController {

    private final RouteService routeService;

    // ✅ Multi-route generate
    // POST /api/routes/generate
    @PostMapping("/generate")
    public List<RouteDetailResponse> generate(@Valid @RequestBody RouteGenerateRequest req) {
        return routeService.generate(req);
    }

    // ✅ List routes by date + optional status + optional driverId
    // GET /api/routes?date=2026-02-01&status=PLANNED&driverId=6
    @GetMapping
    public List<RouteSummaryResponse> list(
            @RequestParam(required = false) LocalDate date,
            @RequestParam(required = false) RouteStatus status,
            @RequestParam(required = false) Long driverId
    ) {
        return routeService.list(date, status, driverId);
    }

    // Get one route with stops + included/excluded
    @GetMapping("/{id}")
    public RouteDetailResponse getOne(@PathVariable Long id) {
        return routeService.getOne(id);
    }

    // Status transitions
    // PATCH /api/routes/{id}/status?value=IN_PROGRESS
    @PatchMapping("/{id}/status")
    public RouteDetailResponse setStatus(@PathVariable Long id, @RequestParam RouteStatus value) {
        return routeService.setStatus(id, value);
    }

    // ✅ E) Assign route to "driver id" (no driver table needed)
    // PATCH /api/routes/{id}/assign?driverId=6
    @PatchMapping("/{id}/assign")
    public RouteDetailResponse assign(@PathVariable Long id, @RequestParam Long driverId) {
        return routeService.assignDriver(id, driverId);
    }
}
