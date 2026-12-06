// package com.example.AuthService;

// import org.springframework.context.annotation.Bean;
// import org.springframework.context.annotation.Configuration;
// import org.springframework.security.config.Customizer;
// import org.springframework.security.config.annotation.web.builders.HttpSecurity;
// import org.springframework.security.web.SecurityFilterChain;

// @Configuration
// public class SecurityConfig {

//     @Bean
//     public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
//         http
//             // 🚨 1. Tell Spring Security to actually USE your CorsConfig.java rules!
//             .cors(Customizer.withDefaults())
            
//             // 🚨 2. Disable CSRF (Mandatory for REST APIs using React)
//             .csrf(csrf -> csrf.disable())
            
//             // 🚨 3. Whitelist the login endpoint so users can get their token
//             .authorizeHttpRequests(auth -> auth
//                 .requestMatchers("/auth/login").permitAll()
//                 .anyRequest().authenticated() // Everything else requires a token
//             );

//         return http.build();
//     }
// }