package com.smartwaste.backend.repository;

import com.smartwaste.backend.entity.Route;
import com.smartwaste.backend.entity.RouteStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.List;

public interface RouteRepository extends JpaRepository<Route, Long> {

    List<Route> findByRouteDateOrderByCreatedAtDesc(LocalDate routeDate);

    List<Route> findByRouteDateAndStatusOrderByCreatedAtDesc(LocalDate routeDate, RouteStatus status);

    // ✅ filter by driver
    List<Route> findByRouteDateAndAssignedDriverIdOrderByCreatedAtDesc(LocalDate routeDate, Long assignedDriverId);

    List<Route> findByRouteDateAndStatusAndAssignedDriverIdOrderByCreatedAtDesc(
            LocalDate routeDate,
            RouteStatus status,
            Long assignedDriverId
    );
}
