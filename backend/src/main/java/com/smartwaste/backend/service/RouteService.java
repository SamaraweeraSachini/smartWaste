package com.smartwaste.backend.service;

import com.smartwaste.backend.dto.*;
import com.smartwaste.backend.entity.*;
import com.smartwaste.backend.repository.BinRepository;
import com.smartwaste.backend.repository.RouteRepository;
import com.smartwaste.backend.repository.RouteStopRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class RouteService {

    private final BinRepository binRepository;
    private final RouteRepository routeRepository;
    private final RouteStopRepository routeStopRepository;

    private static final Duration STALE_AFTER = Duration.ofHours(6);

    private static final double DEFAULT_START_LAT = 6.9271;  // Colombo
    private static final double DEFAULT_START_LNG = 79.8612;

    // ✅ D2 default per bin if capacity_liters missing/null in entity rows
    private static final int DEFAULT_BIN_CAPACITY_LITERS = 120;

    // ✅ Zone Priority (keep your values)
    private static final Map<String, Integer> ZONE_PRIORITY = Map.of(
            "Ward A", 3,
            "Ward B", 2,
            "Ward C", 1
    );

    private int zonePriority(String zone) {
        if (zone == null) return 0;
        return ZONE_PRIORITY.getOrDefault(zone.trim(), 0);
    }

    // ✅ Multi-route generate (+ optional capacity)
    @Transactional
    public List<RouteDetailResponse> generate(RouteGenerateRequest req) {
        LocalDate date = (req.getDate() != null) ? req.getDate() : LocalDate.now();
        int threshold = (req.getThreshold() != null) ? req.getThreshold() : 70;

        boolean includeOverflow = (req.getIncludeOverflow() == null) ? true : req.getIncludeOverflow();
        boolean excludeDisabled = (req.getExcludeDisabled() == null) ? true : req.getExcludeDisabled();

        int cooldownHours = (req.getCooldownHours() != null) ? req.getCooldownHours() : 6;
        boolean excludeStale = (req.getExcludeStale() == null) ? true : req.getExcludeStale();

        double startLat = (req.getStartLat() != null) ? req.getStartLat() : DEFAULT_START_LAT;
        double startLng = (req.getStartLng() != null) ? req.getStartLng() : DEFAULT_START_LNG;

        // maxStops now means "max stops per route"
        int maxStops = (req.getMaxStops() != null) ? req.getMaxStops() : 50;

        // ✅ D2: optional route capacity limit (liters)
        Integer truckCapacityLiters = req.getTruckCapacityLiters(); // can be null (no capacity limit)

        Instant now = Instant.now();
        Instant cooldownCutoff = now.minus(Duration.ofHours(cooldownHours));

        List<Bin> allBins = binRepository.findAll();

        // decision-time excluded + selected
        List<ExcludedBinResponse> excluded = new ArrayList<>();
        List<Bin> selected = new ArrayList<>();

        for (Bin b : allBins) {
            boolean isOverflow = Boolean.TRUE.equals(b.getOverflow());
            int fill = (b.getFillLevel() != null) ? b.getFillLevel() : 0;

            // 1) disabled
            if (excludeDisabled && !Boolean.TRUE.equals(b.getEnabled())) {
                excluded.add(toExcluded(b, ExclusionReason.DISABLED));
                continue;
            }

            // 2) stale
            boolean hasSensor = b.getLastSensorAt() != null;
            boolean isStale = (!hasSensor) || b.getLastSensorAt().isBefore(now.minus(STALE_AFTER));
            if (excludeStale && isStale && !(includeOverflow && isOverflow)) {
                excluded.add(toExcluded(b, ExclusionReason.STALE_EXCLUDED));
                continue;
            }

            // 3) cooldown
            if (b.getLastCollectedAt() != null
                    && b.getLastCollectedAt().isAfter(cooldownCutoff)
                    && !(includeOverflow && isOverflow)) {
                excluded.add(toExcluded(b, ExclusionReason.COOLDOWN));
                continue;
            }

            // 4) threshold
            boolean passThreshold = fill >= threshold;

            if ((includeOverflow && isOverflow) || passThreshold) {
                selected.add(b);
            } else {
                excluded.add(toExcluded(b, ExclusionReason.BELOW_THRESHOLD));
            }
        }

        // Priority logic: overflow first, then normal bins sorted by zone priority then fill
        List<Bin> overflowBins = selected.stream()
                .filter(b -> Boolean.TRUE.equals(b.getOverflow()))
                .collect(Collectors.toList());

        List<Bin> normalBins = selected.stream()
                .filter(b -> !Boolean.TRUE.equals(b.getOverflow()))
                .sorted((a, b) -> {
                    int pa = zonePriority(a.getZone());
                    int pb = zonePriority(b.getZone());
                    if (pa != pb) return Integer.compare(pb, pa);

                    int fa = (a.getFillLevel() != null ? a.getFillLevel() : 0);
                    int fb = (b.getFillLevel() != null ? b.getFillLevel() : 0);
                    return Integer.compare(fb, fa);
                })
                .collect(Collectors.toList());

        // Ordering: overflow group nearest-neighbor, then normal group greedy with fill+zone
        List<Bin> orderedAll = new ArrayList<>();
        LatLng cursor = new LatLng(startLat, startLng);

        List<Bin> overflowOrdered = nearestNeighbor(cursor, overflowBins);
        orderedAll.addAll(overflowOrdered);

        if (!overflowOrdered.isEmpty()) {
            Bin last = overflowOrdered.get(overflowOrdered.size() - 1);
            cursor = new LatLng(last.getLatitude(), last.getLongitude());
        }

        List<Bin> normalOrdered = greedyDistanceFillZone(cursor, normalBins);
        orderedAll.addAll(normalOrdered);

        // ✅ Split into multiple routes using BOTH:
        // - maxStops per route
        // - optional truckCapacityLiters per route
        List<RouteDetailResponse> createdRoutes = new ArrayList<>();

        List<Bin> current = new ArrayList<>();
        int currentStops = 0;
        double currentLiters = 0.0;

        for (Bin b : orderedAll) {
            boolean wouldExceedStops = currentStops >= maxStops;

            double estLiters = estimateLiters(b);
            boolean capacityEnabled = (truckCapacityLiters != null && truckCapacityLiters > 0);
            boolean wouldExceedCapacity = capacityEnabled && (currentLiters + estLiters) > truckCapacityLiters;

            // if starting a new route is needed, flush current route first
            if (!current.isEmpty() && (wouldExceedStops || wouldExceedCapacity)) {
                RouteDetailResponse created = createOneRoute(
                        date,
                        threshold,
                        cooldownHours,
                        startLat,
                        startLng,
                        includeOverflow,
                        excludeDisabled,
                        excludeStale,
                        maxStops,
                        truckCapacityLiters,
                        current,
                        excluded
                );
                createdRoutes.add(created);

                current = new ArrayList<>();
                currentStops = 0;
                currentLiters = 0.0;
            }

            // now try add this bin to current
            // if capacity enabled and even single bin exceeds capacity, still allow it as a solo route
            if (truckCapacityLiters != null && truckCapacityLiters > 0) {
                if (!current.isEmpty() && (currentLiters + estLiters) > truckCapacityLiters) {
                    // can't fit into this route, skip for now (will try in next route)
                    // but since we just flushed above, this should rarely happen
                }
            }

            current.add(b);
            currentStops++;
            currentLiters += estLiters;
        }

        if (!current.isEmpty()) {
            RouteDetailResponse created = createOneRoute(
                    date,
                    threshold,
                    cooldownHours,
                    startLat,
                    startLng,
                    includeOverflow,
                    excludeDisabled,
                    excludeStale,
                    maxStops,
                    truckCapacityLiters,
                    current,
                    excluded
            );
            createdRoutes.add(created);
        }

        // ✅ If capacity enabled, bins that passed rules but never made into any route can be marked CAPACITY_LIMIT
        // In your current splitting logic, everything gets placed, so this is mostly a safety net.
        return createdRoutes;
    }

    private RouteDetailResponse createOneRoute(
            LocalDate date,
            int threshold,
            int cooldownHours,
            double startLat,
            double startLng,
            boolean includeOverflow,
            boolean excludeDisabled,
            boolean excludeStale,
            int maxStops,
            Integer truckCapacityLiters,
            List<Bin> ordered,
            List<ExcludedBinResponse> excludedFromDecision
    ) {
        Route route = Route.builder()
                .routeDate(date)
                .status(RouteStatus.PLANNED)
                .threshold(threshold)
                .cooldownHours(cooldownHours)
                .startLat(startLat)
                .startLng(startLng)
                .includeOverflow(includeOverflow)
                .excludeDisabled(excludeDisabled)
                .excludeStale(excludeStale)
                .maxStops(maxStops)
                .truckCapacityLiters(truckCapacityLiters)
                .totalStops(ordered.size())
                .estimatedDistanceKm(0.0)
                .estimatedTimeMin(0)
                .build();

        Route savedRoute = routeRepository.save(route);

        double totalDistance = 0.0;
        LatLng prev = new LatLng(startLat, startLng);

        List<RouteStop> stops = new ArrayList<>();
        for (int i = 0; i < ordered.size(); i++) {
            Bin b = ordered.get(i);

            double dist = haversineKm(prev.lat, prev.lng, b.getLatitude(), b.getLongitude());
            totalDistance += dist;

            RouteStop stop = RouteStop.builder()
                    .route(savedRoute)
                    .bin(b)
                    .sequence(i)
                    .distanceFromPrevKm(dist)
                    .binCode(b.getCode())
                    .zone(b.getZone())
                    .lat(b.getLatitude())
                    .lng(b.getLongitude())
                    .fillLevel(b.getFillLevel() != null ? b.getFillLevel() : 0)
                    .overflow(Boolean.TRUE.equals(b.getOverflow()))
                    .status(b.getStatus() != null ? b.getStatus() : BinStatus.NORMAL)
                    .build();

            stops.add(stop);
            prev = new LatLng(b.getLatitude(), b.getLongitude());
        }

        routeStopRepository.saveAll(stops);

        int estTravelMin = (int) Math.round((totalDistance / 25.0) * 60.0);
        int estServiceMin = ordered.size() * 5;
        int estTotalMin = estTravelMin + estServiceMin;

        savedRoute.setEstimatedDistanceKm(round2(totalDistance));
        savedRoute.setEstimatedTimeMin(estTotalMin);
        savedRoute.setTotalStops(ordered.size());
        Route updatedRoute = routeRepository.save(savedRoute);

        List<IncludedBinResponse> includedBins = ordered.stream().map(this::toIncluded).toList();

        RouteDetailResponse detail = toDetail(updatedRoute, stops);
        detail.setIncludedBins(includedBins);

        // generate(): attach decision-time excluded list
        detail.setExcludedBins(excludedFromDecision);

        return detail;
    }

    // ✅ E) list by date + optional status + optional driverId
    public List<RouteSummaryResponse> list(LocalDate date, RouteStatus status, Long driverId) {
        LocalDate d = (date != null) ? date : LocalDate.now();

        List<Route> routes;

        if (driverId != null && status != null) {
            routes = routeRepository.findByRouteDateAndStatusAndAssignedDriverIdOrderByCreatedAtDesc(d, status, driverId);
        } else if (driverId != null) {
            routes = routeRepository.findByRouteDateAndAssignedDriverIdOrderByCreatedAtDesc(d, driverId);
        } else if (status != null) {
            routes = routeRepository.findByRouteDateAndStatusOrderByCreatedAtDesc(d, status);
        } else {
            routes = routeRepository.findByRouteDateOrderByCreatedAtDesc(d);
        }

        return routes.stream().map(this::toSummary).toList();
    }

    // ✅ E) assign driver id
    @Transactional
    public RouteDetailResponse assignDriver(Long id, Long driverId) {
        Route route = routeRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Route not found"));

        route.setAssignedDriverId(driverId);
        Route saved = routeRepository.save(route);

        List<RouteStop> stops = routeStopRepository.findByRouteIdOrderBySequenceAsc(id);
        RouteDetailResponse detail = toDetail(saved, stops);

        detail.setIncludedBins(stops.stream().map(this::toIncludedFromStop).toList());

        // global included ids for this date (multi-route correctness)
        Set<Long> includedIds = computeGlobalIncludedBinIds(saved.getRouteDate());
        detail.setExcludedBins(computeExcluded(saved, includedIds));

        return detail;
    }

    public RouteDetailResponse getOne(Long id) {
        Route route = routeRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Route not found"));

        List<RouteStop> stops = routeStopRepository.findByRouteIdOrderBySequenceAsc(id);

        RouteDetailResponse detail = toDetail(route, stops);

        detail.setIncludedBins(stops.stream().map(this::toIncludedFromStop).toList());

        // ✅ IMPORTANT: global included ids for the date (prevents bins in Route #2 showing as "excluded" in Route #1)
        Set<Long> includedIds = computeGlobalIncludedBinIds(route.getRouteDate());
        detail.setExcludedBins(computeExcluded(route, includedIds));

        return detail;
    }

    @Transactional
    public RouteDetailResponse setStatus(Long id, RouteStatus next) {
        Route route = routeRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Route not found"));

        RouteStatus current = route.getStatus();

        if (next == RouteStatus.CANCELLED) {
            if (current == RouteStatus.COMPLETED) {
                throw new RuntimeException("Cannot cancel a COMPLETED route");
            }
            route.setStatus(RouteStatus.CANCELLED);
        } else if (current == RouteStatus.PLANNED && next == RouteStatus.IN_PROGRESS) {
            route.setStatus(RouteStatus.IN_PROGRESS);
        } else if (current == RouteStatus.IN_PROGRESS && next == RouteStatus.COMPLETED) {
            route.setStatus(RouteStatus.COMPLETED);
        } else {
            throw new RuntimeException("Invalid status transition: " + current + " -> " + next);
        }

        Route saved = routeRepository.save(route);
        List<RouteStop> stops = routeStopRepository.findByRouteIdOrderBySequenceAsc(id);

        RouteDetailResponse detail = toDetail(saved, stops);
        detail.setIncludedBins(stops.stream().map(this::toIncludedFromStop).toList());

        Set<Long> includedIds = computeGlobalIncludedBinIds(saved.getRouteDate());
        detail.setExcludedBins(computeExcluded(saved, includedIds));

        return detail;
    }

    // ✅ global included set for a date (for multi-route)
    private Set<Long> computeGlobalIncludedBinIds(LocalDate date) {
        List<Route> routes = routeRepository.findByRouteDateOrderByCreatedAtDesc(date);
        List<Long> ids = routes.stream().map(Route::getId).toList();
        if (ids.isEmpty()) return new HashSet<>();

        List<RouteStop> stops = routeStopRepository.findByRouteIdIn(ids);

        return stops.stream()
                .map(s -> s.getBin().getId())
                .collect(Collectors.toSet());
    }

    // ---------- excluded recompute ----------
    private List<ExcludedBinResponse> computeExcluded(Route route, Set<Long> includedIds) {
        Instant now = Instant.now();
        Instant cooldownCutoff = now.minus(Duration.ofHours(route.getCooldownHours()));

        int threshold = route.getThreshold();
        boolean includeOverflow = Boolean.TRUE.equals(route.getIncludeOverflow());
        boolean excludeDisabled = Boolean.TRUE.equals(route.getExcludeDisabled());
        boolean excludeStale = Boolean.TRUE.equals(route.getExcludeStale());

        List<Bin> all = binRepository.findAll();
        List<ExcludedBinResponse> out = new ArrayList<>();

        for (Bin b : all) {
            if (includedIds.contains(b.getId())) continue;

            boolean isOverflow = Boolean.TRUE.equals(b.getOverflow());
            int fill = (b.getFillLevel() != null) ? b.getFillLevel() : 0;

            if (includeOverflow && isOverflow) continue;

            if (excludeDisabled && !Boolean.TRUE.equals(b.getEnabled())) {
                out.add(toExcluded(b, ExclusionReason.DISABLED));
                continue;
            }

            boolean hasSensor = b.getLastSensorAt() != null;
            boolean isStale = (!hasSensor) || b.getLastSensorAt().isBefore(now.minus(STALE_AFTER));
            if (excludeStale && isStale) {
                out.add(toExcluded(b, ExclusionReason.STALE_EXCLUDED));
                continue;
            }

            if (b.getLastCollectedAt() != null && b.getLastCollectedAt().isAfter(cooldownCutoff)) {
                out.add(toExcluded(b, ExclusionReason.COOLDOWN));
                continue;
            }

            if (fill < threshold) {
                out.add(toExcluded(b, ExclusionReason.BELOW_THRESHOLD));
                continue;
            }

            // If it passes all rules but wasn't included globally for the day,
            // you can optionally label it as capacity-limited when capacity is enabled.
            if (route.getTruckCapacityLiters() != null && route.getTruckCapacityLiters() > 0) {
                out.add(toExcluded(b, ExclusionReason.CAPACITY_LIMIT));
            }
        }

        out.sort((a, b) -> {
            int r = a.getReason().name().compareTo(b.getReason().name());
            if (r != 0) return r;
            return Integer.compare(b.getFillLevel(), a.getFillLevel());
        });

        return out;
    }

    // ---------- helpers ----------
    private RouteSummaryResponse toSummary(Route r) {
        return RouteSummaryResponse.builder()
                .id(r.getId())
                .routeDate(r.getRouteDate())
                .status(r.getStatus())
                .threshold(r.getThreshold())
                .cooldownHours(r.getCooldownHours())
                .startLat(r.getStartLat())
                .startLng(r.getStartLng())
                .totalStops(r.getTotalStops())
                .estimatedDistanceKm(r.getEstimatedDistanceKm())
                .estimatedTimeMin(r.getEstimatedTimeMin())
                .createdAt(r.getCreatedAt())
                .build();
    }

    private RouteDetailResponse toDetail(Route r, List<RouteStop> stops) {
        List<RouteStopResponse> stopResponses = stops.stream()
                .sorted(Comparator.comparingInt(RouteStop::getSequence))
                .map(s -> RouteStopResponse.builder()
                        .sequence(s.getSequence())
                        .binId(s.getBin().getId())
                        .binCode(s.getBinCode())
                        .zone(s.getZone())
                        .lat(s.getLat())
                        .lng(s.getLng())
                        .fillLevel(s.getFillLevel())
                        .overflow(s.getOverflow())
                        .status(s.getStatus())
                        .distanceFromPrevKm(round2(s.getDistanceFromPrevKm()))
                        .build()
                )
                .toList();

        return RouteDetailResponse.builder()
                .id(r.getId())
                .routeDate(r.getRouteDate())
                .status(r.getStatus())
                .threshold(r.getThreshold())
                .cooldownHours(r.getCooldownHours())
                .startLat(r.getStartLat())
                .startLng(r.getStartLng())
                .totalStops(r.getTotalStops())
                .estimatedDistanceKm(r.getEstimatedDistanceKm())
                .estimatedTimeMin(r.getEstimatedTimeMin())
                .createdAt(r.getCreatedAt())
                .stops(stopResponses)
                .build();
    }

    private IncludedBinResponse toIncluded(Bin b) {
        return IncludedBinResponse.builder()
                .binId(b.getId())
                .binCode(b.getCode())
                .zone(b.getZone())
                .lat(b.getLatitude())
                .lng(b.getLongitude())
                .fillLevel(b.getFillLevel() != null ? b.getFillLevel() : 0)
                .overflow(Boolean.TRUE.equals(b.getOverflow()))
                .status(b.getStatus() != null ? b.getStatus() : BinStatus.NORMAL)
                .build();
    }

    private IncludedBinResponse toIncludedFromStop(RouteStop s) {
        return IncludedBinResponse.builder()
                .binId(s.getBin().getId())
                .binCode(s.getBinCode())
                .zone(s.getZone())
                .lat(s.getLat())
                .lng(s.getLng())
                .fillLevel(s.getFillLevel())
                .overflow(s.getOverflow())
                .status(s.getStatus())
                .build();
    }

    private ExcludedBinResponse toExcluded(Bin b, ExclusionReason reason) {
        return ExcludedBinResponse.builder()
                .binId(b.getId())
                .binCode(b.getCode())
                .zone(b.getZone())
                .lat(b.getLatitude())
                .lng(b.getLongitude())
                .fillLevel(b.getFillLevel() != null ? b.getFillLevel() : 0)
                .overflow(Boolean.TRUE.equals(b.getOverflow()))
                .status(b.getStatus() != null ? b.getStatus() : BinStatus.NORMAL)
                .reason(reason)
                .build();
    }

    private static class LatLng {
        final double lat;
        final double lng;
        LatLng(double lat, double lng) { this.lat = lat; this.lng = lng; }
    }

    private List<Bin> nearestNeighbor(LatLng start, List<Bin> bins) {
        List<Bin> remaining = new ArrayList<>(bins);
        List<Bin> result = new ArrayList<>();
        LatLng cursor = start;

        while (!remaining.isEmpty()) {
            Bin best = null;
            double bestDist = Double.MAX_VALUE;

            for (Bin b : remaining) {
                double d = haversineKm(cursor.lat, cursor.lng, b.getLatitude(), b.getLongitude());
                if (d < bestDist) {
                    bestDist = d;
                    best = b;
                }
            }

            result.add(best);
            remaining.remove(best);
            cursor = new LatLng(best.getLatitude(), best.getLongitude());
        }

        return result;
    }

    private List<Bin> greedyDistanceFillZone(LatLng start, List<Bin> bins) {
        List<Bin> remaining = new ArrayList<>(bins);
        List<Bin> result = new ArrayList<>();
        LatLng cursor = start;

        while (!remaining.isEmpty()) {
            Bin best = null;
            double bestScore = Double.MAX_VALUE;

            for (Bin b : remaining) {
                double dist = haversineKm(cursor.lat, cursor.lng, b.getLatitude(), b.getLongitude());

                int fill = (b.getFillLevel() != null) ? b.getFillLevel() : 0;
                int zp = zonePriority(b.getZone());

                double fillBonus = fill / 50.0;     // 0..2
                double zoneBonus = zp * 0.8;

                double score = dist - fillBonus - zoneBonus;

                if (b.getStatus() == BinStatus.FULL) score -= 0.4;

                if (score < bestScore) {
                    bestScore = score;
                    best = b;
                }
            }

            result.add(best);
            remaining.remove(best);
            cursor = new LatLng(best.getLatitude(), best.getLongitude());
        }

        return result;
    }

    private double haversineKm(double lat1, double lon1, double lat2, double lon2) {
        final double R = 6371.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);

        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2) * Math.sin(dLon / 2);

        double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }

    private double round2(double x) {
        return Math.round(x * 100.0) / 100.0;
    }

    // ✅ D2 liters estimate
    private double estimateLiters(Bin b) {
        int fill = (b.getFillLevel() != null) ? b.getFillLevel() : 0;

        // you MUST add capacityLiters field to Bin entity for D2 (see below)
        Integer cap = null;
        try {
            cap = (Integer) b.getClass().getMethod("getCapacityLiters").invoke(b);
        } catch (Exception ignored) {
        }
        int capacityLiters = (cap != null) ? cap : DEFAULT_BIN_CAPACITY_LITERS;

        return (capacityLiters * (fill / 100.0));
    }
}
