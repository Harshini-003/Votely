package com.votely.common;

import java.util.UUID;
import java.util.Map;
import com.votely.auth.AuthFailure;
import org.springframework.web.bind.MethodArgumentNotValidException;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

@RestControllerAdvice
public class ApiExceptionHandler extends ResponseEntityExceptionHandler {
    private static final Logger LOG = LoggerFactory.getLogger(ApiExceptionHandler.class);

    @Override
    protected ProblemDetail createProblemDetail(Exception error, org.springframework.http.HttpStatusCode status,
                                                String detail, String code, Object[] arguments,
                                                org.springframework.web.context.request.WebRequest request) {
        var problem = super.createProblemDetail(error, status, detail, code, arguments, request);
        problem.setProperty("code", "REQUEST_ERROR");
        problem.setProperty("traceId", UUID.randomUUID().toString());
        return problem;
    }

    @ExceptionHandler(AuthFailure.class)
    ProblemDetail authFailure(AuthFailure error) {
        var problem = ProblemDetail.forStatusAndDetail(error.status(), error.getMessage());
        problem.setProperty("code", error.code());
        problem.setProperty("traceId", UUID.randomUUID().toString());
        return problem;
    }

    @Override
    protected org.springframework.http.ResponseEntity<Object> handleMethodArgumentNotValid(
            MethodArgumentNotValidException error, org.springframework.http.HttpHeaders headers,
            org.springframework.http.HttpStatusCode status,
            org.springframework.web.context.request.WebRequest request) {
        var problem = createProblemDetail(error, status, "Check the highlighted fields.", null, null, request);
        problem.setProperty("violations", error.getBindingResult().getFieldErrors().stream()
                .map(field -> Map.of("field", field.getField(), "message",
                        field.getDefaultMessage() == null ? "Invalid value" : field.getDefaultMessage()))
                .toList());
        return handleExceptionInternal(error, problem, headers, status, request);
    }

    @ExceptionHandler(Exception.class)
    ProblemDetail unexpected(Exception error) {
        var traceId = UUID.randomUUID().toString();
        LOG.error("Request failed; traceId={}, errorType={}", traceId, error.getClass().getSimpleName());
        var problem = ProblemDetail.forStatus(HttpStatus.INTERNAL_SERVER_ERROR);
        problem.setProperty("code", "INTERNAL_ERROR");
        problem.setProperty("traceId", traceId);
        return problem;
    }
}
