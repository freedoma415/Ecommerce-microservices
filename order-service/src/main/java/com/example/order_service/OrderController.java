package com.example.order_service; // Adjust if your base package name is different

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/orders")
public class OrderController {

    @Autowired
    private OrderRepository repository;

    // Fetch all cash orders
    @GetMapping
    public List<Order> getAllOrders() {
        return repository.findAll();
    }

    // Record a new cash sale using productName (no buyerName, cardNumber, or
    // orderNumber)
    @PostMapping
    public ResponseEntity<Order> createOrder(@RequestBody Order order) {
        if (order.getProductName() == null || order.getProductName().isBlank()) {
            return ResponseEntity.badRequest().build();
        }
        if (order.getQuantity() <= 0) {
            order.setQuantity(1);
        }
        if (order.getPaymentMethod() == null || order.getPaymentMethod().isBlank()) {
            order.setPaymentMethod("CASH");
        }
        if (order.getCreatedAt() == null) {
            order.setCreatedAt(LocalDateTime.now());
        }
        return ResponseEntity.ok(repository.save(order));
    }
}