package com.votely.auth;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

interface Accounts extends JpaRepository<Account, String> {
    Optional<Account> findByEmail(String email);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from Account a where a.email = :email")
    Optional<Account> lockByEmail(@Param("email") String email);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from Account a where a.id = :id")
    Optional<Account> lock(@Param("id") String id);
}

interface Roles extends JpaRepository<Role, String> {}

interface RefreshTokens extends JpaRepository<RefreshToken, String> {
    @Query("select t.account.id from RefreshToken t where t.tokenHash = :hash")
    Optional<String> ownerId(@Param("hash") String hash);

    List<RefreshToken> findByAccountIdAndRevokedAtIsNullAndExpiresAtAfter(String id, Instant now);
    boolean existsByAccountIdAndFamilyIdAndRevokedAtIsNullAndExpiresAtAfterAndAccountStatusAndAccountEmailVerifiedTrue(
            String id, String family, Instant now, String status);

    @Modifying
    @Query("""
            update RefreshToken t set t.revokedAt = :now, t.revocationReason = :reason
            where t.account.id = :user and t.revokedAt is null
            and (:family is null or t.familyId = :family)
            """)
    void revoke(@Param("user") String user, @Param("family") String family, @Param("now") Instant now, @Param("reason") String reason);

    @Modifying
    @Query("""
            update RefreshToken t set t.revokedAt = :now, t.revocationReason = 'SIGN_OUT'
            where t.account.id = :user and t.revokedAt is null and t.familyId <> :family
            """)
    void revokeOthers(@Param("user") String user, @Param("family") String family, @Param("now") Instant now);
}

interface VerificationTokens extends JpaRepository<VerificationToken, String> {
    @Query("select t.account.id from VerificationToken t where t.tokenHash = :hash")
    Optional<String> ownerId(@Param("hash") String hash);

    @Modifying
    @Query("update VerificationToken t set t.consumedAt = :now where t.account.id = :user and t.consumedAt is null")
    void consumeAll(@Param("user") String user, @Param("now") Instant now);
}

interface ResetTokens extends JpaRepository<ResetToken, String> {
    @Query("select t.account.id from ResetToken t where t.tokenHash = :hash")
    Optional<String> ownerId(@Param("hash") String hash);

    @Modifying
    @Query("update ResetToken t set t.consumedAt = :now where t.account.id = :user and t.consumedAt is null")
    void consumeAll(@Param("user") String user, @Param("now") Instant now);
}

interface Audits extends JpaRepository<AuthAudit, String> {}
