CREATE TABLE elections (
 id VARCHAR(36) PRIMARY KEY, owner_id VARCHAR(36) NOT NULL,
 title VARCHAR(200) NOT NULL, organization VARCHAR(160) NOT NULL, category VARCHAR(24) NOT NULL,
 description VARCHAR(3000) NOT NULL, rules VARCHAR(3000) NOT NULL,
 status VARCHAR(24) NOT NULL, private_election BOOLEAN NOT NULL, allow_multiple_nominations BOOLEAN NOT NULL,
 nomination_open TIMESTAMP(6) NOT NULL, nomination_close TIMESTAMP(6) NOT NULL,
 voting_open TIMESTAMP(6) NOT NULL, voting_close TIMESTAMP(6) NOT NULL,
 created_at TIMESTAMP(6) NOT NULL, updated_at TIMESTAMP(6) NOT NULL, revision BIGINT NOT NULL,
 FOREIGN KEY(owner_id) REFERENCES users(id),
 CHECK(nomination_open < nomination_close AND nomination_close <= voting_open AND voting_open < voting_close)
);
CREATE INDEX ix_elections_owner ON elections(owner_id,created_at);
CREATE INDEX ix_elections_discovery ON elections(private_election,status,voting_open);
CREATE TABLE election_positions (
 id VARCHAR(36) PRIMARY KEY, election_id VARCHAR(36) NOT NULL, name VARCHAR(100) NOT NULL,
 description VARCHAR(1000) NOT NULL, eligibility_rules VARCHAR(1000) NOT NULL,
 seats INT NOT NULL, minimum INT NOT NULL, maximum INT NOT NULL, display_order INT NOT NULL,
 UNIQUE(id,election_id), UNIQUE(election_id,name), UNIQUE(election_id,display_order),
 FOREIGN KEY(election_id) REFERENCES elections(id),
 CHECK(seats>=1 AND minimum>=0 AND maximum>=1 AND minimum<=maximum)
);
CREATE TABLE election_nominations (
 id VARCHAR(36) PRIMARY KEY, election_id VARCHAR(36) NOT NULL, position_id VARCHAR(36) NOT NULL,
 applicant_id VARCHAR(36) NOT NULL, name VARCHAR(120) NOT NULL,
 biography VARCHAR(3000) NOT NULL, qualifications VARCHAR(3000) NOT NULL, achievements VARCHAR(3000) NOT NULL,
 manifesto VARCHAR(3000) NOT NULL, goals VARCHAR(3000) NOT NULL, campaign_url VARCHAR(500),
 status VARCHAR(12) NOT NULL, rejection_reason VARCHAR(500), created_at TIMESTAMP(6) NOT NULL,
 UNIQUE(id,position_id,election_id), UNIQUE(position_id,applicant_id),
 FOREIGN KEY(position_id,election_id) REFERENCES election_positions(id,election_id),
 FOREIGN KEY(applicant_id) REFERENCES users(id)
);
CREATE INDEX ix_election_nominations ON election_nominations(election_id,status,position_id);
CREATE TABLE election_eligible_voters (
 election_id VARCHAR(36) NOT NULL, voter_id VARCHAR(36) NOT NULL, PRIMARY KEY(election_id,voter_id),
 FOREIGN KEY(election_id) REFERENCES elections(id), FOREIGN KEY(voter_id) REFERENCES users(id)
);
CREATE TABLE election_participation (
 election_id VARCHAR(36) NOT NULL, voter_id VARCHAR(36) NOT NULL, receipt_id VARCHAR(36) NOT NULL UNIQUE,
 request_key VARCHAR(36) NOT NULL, request_digest VARCHAR(64) NOT NULL,
 PRIMARY KEY(election_id,voter_id),
 FOREIGN KEY(election_id) REFERENCES elections(id), FOREIGN KEY(voter_id) REFERENCES users(id)
);
CREATE INDEX ix_election_history ON election_participation(voter_id,election_id);
CREATE TABLE election_ballots (
 id VARCHAR(36) PRIMARY KEY, election_id VARCHAR(36) NOT NULL, UNIQUE(id,election_id),
 FOREIGN KEY(election_id) REFERENCES elections(id)
);
CREATE TABLE election_ballot_selections (
 ballot_id VARCHAR(36) NOT NULL, election_id VARCHAR(36) NOT NULL, position_id VARCHAR(36) NOT NULL, candidate_id VARCHAR(36) NOT NULL,
 PRIMARY KEY(ballot_id,candidate_id),
 FOREIGN KEY(ballot_id,election_id) REFERENCES election_ballots(id,election_id),
 FOREIGN KEY(candidate_id,position_id,election_id) REFERENCES election_nominations(id,position_id,election_id)
);
CREATE INDEX ix_election_tally ON election_ballot_selections(election_id,position_id,candidate_id);
CREATE TABLE election_audit_logs (
 id VARCHAR(36) PRIMARY KEY,election_id VARCHAR(36) NOT NULL,actor_id VARCHAR(36) NOT NULL,
 action VARCHAR(32) NOT NULL, subject_id VARCHAR(36), reason VARCHAR(500),created_at TIMESTAMP(6) NOT NULL,
 FOREIGN KEY(election_id) REFERENCES elections(id), FOREIGN KEY(actor_id) REFERENCES users(id)
);
CREATE INDEX ix_election_audit ON election_audit_logs(election_id,created_at);

CREATE TABLE election_tie_resolutions (
 position_id VARCHAR(36) PRIMARY KEY,election_id VARCHAR(36) NOT NULL,
 UNIQUE(position_id,election_id),
 FOREIGN KEY(position_id,election_id) REFERENCES election_positions(id,election_id)
);
CREATE TABLE election_tie_winners (
 position_id VARCHAR(36) NOT NULL,election_id VARCHAR(36) NOT NULL,candidate_id VARCHAR(36) NOT NULL,
 PRIMARY KEY(position_id,candidate_id),
 FOREIGN KEY(position_id,election_id) REFERENCES election_tie_resolutions(position_id,election_id),
 FOREIGN KEY(candidate_id,position_id,election_id) REFERENCES election_nominations(id,position_id,election_id)
);
