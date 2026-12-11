package com.votely.poll;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

interface Participations extends JpaRepository<Participation,Participation.Key> {
    Optional<Participation> findByReceiptIdAndIdVoterId(String receiptId,String voterId);
}
