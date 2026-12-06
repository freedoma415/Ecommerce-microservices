package com.example.AuthService;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/auth")
public class AuthController {

    @Autowired
    private JwtService jwtService;

    @PostMapping("/login")
    public String login(@RequestParam String username, @RequestParam String password) {
        
        System.out.println("🔐 [AUTH] Login attempt received for user: " + username);

        // Simulated database check
        if ("Fridom".equalsIgnoreCase(username) && "password123".equals(password)) {
            
            System.out.println("✅ [AUTH] Credentials verified! Generating JWT...");
            
            // This now returns a REAL signed JWT token
            String token = jwtService.generateToken(username);
            
            return token;
            
        } else {
            System.out.println("🚨 [AUTH] INTRUDER ALERT: Invalid credentials!");
            throw new RuntimeException("Invalid Access");
        }
    }
}