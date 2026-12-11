package com.votely.election;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import java.util.Optional;

interface Elections extends JpaRepository<Election,String>, JpaSpecificationExecutor<Election> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from Election e where e.id=:id")
    Optional<Election> manage(@Param("id") String id);

    @Lock(LockModeType.PESSIMISTIC_READ)
    @Query("select e from Election e where e.id=:id")
    Optional<Election> vote(@Param("id") String id);
}
