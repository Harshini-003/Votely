package com.votely.poll;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import javax.imageio.ImageIO;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.core.io.*;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.*;
import org.springframework.web.multipart.MultipartFile;

@Component
@Profile("!preview")
public class PollImageStorage {
    private final Path directory;
    PollImageStorage(@Value("${POLL_IMAGE_DIRECTORY:.votely-poll-images}") String directory) {
        this.directory=Path.of(directory).toAbsolutePath().normalize();
    }
    public String write(MultipartFile file) {
        if (file.isEmpty() || file.getSize()>5*1024*1024) throw PollApi.bad("Upload an image up to 5 MB.");
        try(var in=ImageIO.createImageInputStream(file.getInputStream())) {
            var readers=ImageIO.getImageReaders(in);
            if (!readers.hasNext()) throw PollApi.bad("Upload a PNG or JPEG image.");
            var reader=readers.next();
            try {
                if (!Set.of("PNG","JPEG").contains(reader.getFormatName().toUpperCase(Locale.ROOT))) throw PollApi.bad("Upload a PNG or JPEG image.");
                reader.setInput(in,true,true);
                if (reader.getWidth(0)>3000 || reader.getHeight(0)>3000) throw PollApi.bad("Image dimensions cannot exceed 3000 pixels.");
                var image=reader.read(0);
                Files.createDirectories(directory);
                var key=UUID.randomUUID().toString();
                var target = Files.createFile(path(key));
                try(var out=Files.newOutputStream(target)) {
                    if(!ImageIO.write(image,"PNG",out)) throw new IOException("Unable to encode PNG");
                } catch(IOException e) { remove(key); throw e; }
                return key;
            } finally { reader.dispose(); }
        } catch(IOException e) { throw PollApi.bad("The image could not be read or stored."); }
    }
    public Resource read(String key) {
        var resource=new FileSystemResource(path(key));
        if(!resource.isReadable()) throw PollApi.missing();
        return resource;
    }
    public void remove(String key) { try { Files.deleteIfExists(path(key)); } catch(IOException ignored) { } }
    private Path path(String key) {
        if(!key.matches("[a-f0-9-]{36}")) throw PollApi.missing();
        return directory.resolve(key+".png");
    }
    public void afterCommit(Runnable action) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit(){ action.run(); }
        });
    }
    public void onRollback(Runnable action) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCompletion(int status){ if(status!=STATUS_COMMITTED) action.run(); }
        });
    }
}
