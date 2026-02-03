package com.smartwaste.backend.repository;

import com.smartwaste.backend.entity.RouteStop;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface RouteStopRepository extends JpaRepository<RouteStop, Long> {

    List<RouteStop> findByRouteIdOrderBySequenceAsc(Long routeId);

    // ✅ used to build "global included bin ids" for a date (multi-route correctness)
    List<RouteStop> findByRouteIdIn(List<Long> routeIds);
}
