package com.votely.auth;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Component
@Profile("!preview")
class AuthMailer {
    private static final Logger LOG = LoggerFactory.getLogger(AuthMailer.class);
    private final AuthSettings settings;
    private final ObjectProvider<JavaMailSender> sender;
    private final Environment environment;

    AuthMailer(AuthSettings settings, ObjectProvider<JavaMailSender> sender, Environment environment) {
        this.settings = settings;
        this.sender = sender;
        this.environment = environment;
    }

    void schedule(String recipient, String title, String page, String token) {
        String link = settings.frontendUrl().resolve("/" + page + "#token=" + token).toString();
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() {
                deliver(recipient, title, link);
            }
        });
    }

    private void deliver(String recipient, String title, String link) {
        try {
            if (settings.devMail() && environment.acceptsProfiles(Profiles.of("dev"))) {
                Path directory = Files.createDirectories(Path.of(settings.devMailDirectory()));
                Files.writeString(directory.resolve(UUID.randomUUID() + ".txt"),
                        "To: " + recipient + "\nSubject: " + title + "\n\n" + link + "\n",
                        StandardCharsets.UTF_8, StandardOpenOption.CREATE_NEW);
                return;
            }
            var mail = sender.getIfAvailable();
            if (mail == null || !org.springframework.util.StringUtils.hasText(environment.getProperty("spring.mail.host"))) {
                LOG.warn("Authentication email delivery is not configured.");
                return;
            }
            var message = new SimpleMailMessage();
            message.setFrom(settings.mailFrom());
            message.setTo(recipient);
            message.setSubject(title);
            message.setText(link + "\n\nIf you did not request this, you can ignore this email.");
            mail.send(message);
        } catch (IOException | RuntimeException error) {
            LOG.warn("Authentication email delivery failed.");
        }
    }
}
