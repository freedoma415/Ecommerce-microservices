package com.example.AuthService;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/auth")
public class AuthController {

    @Autowired
    private JwtService jwtService;

    @PostMapping("/login")
    public ResponseEntity<String> login(
            @RequestParam String username,
            @RequestParam String password) {

        // Admin account (full access: Sell, Restock, Add, Edit, Remove)
        if ("Fridom".equalsIgnoreCase(username) && "password123".equals(password)) {
            return ResponseEntity.ok(jwtService.generateToken(username));
        }

        // Employee account (counter access only: Sell & Restock — NO Add, Edit, or
        // Remove)
        if ("employee".equalsIgnoreCase(username) && "emp123".equals(password)) {
            return ResponseEntity.ok(jwtService.generateToken(username));
        }

        return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body("Invalid username or password");
    }
}