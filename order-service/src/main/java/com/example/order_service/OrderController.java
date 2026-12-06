package com.example.order_service;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/orders")
public class OrderController {

    @Autowired
    private OrderRepository orderRepository;

    @Autowired
    private KafkaTemplate<String, Object> kafkaTemplate;

    // 1. Place a new order
    @PostMapping
    public ResponseEntity<String> placeOrder(@RequestBody OrderPlacedEvent request) {
        if (orderRepository.existsByOrderNumber(request.getOrderId())) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body("DUPLICATE_ORDER");
        }

        try {
            Order newOrder = new Order();
            newOrder.setOrderNumber(request.getOrderId());
            newOrder.setProductId(request.getProductId());
            newOrder.setQuantity(request.getQuantity());
            newOrder.setBuyerName(request.getBuyerName());
            newOrder.setCardNumber(request.getCardNumber());
            newOrder.setStatus("PENDING");
            orderRepository.save(newOrder);

            Map<String, Object> payload = new HashMap<>();
            payload.put("orderId", request.getOrderId());
            payload.put("productId", request.getProductId());
            payload.put("quantity", request.getQuantity());
            payload.put("cardNumber", request.getCardNumber());

            kafkaTemplate.send("order-topic", request.getOrderId(), payload);
            
            return ResponseEntity.ok("PENDING");
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body("FAILED");
        }
    }

    // 2. Fetch all orders (Admin/Monitoring)
    @GetMapping
    public List<Order> getAllOrders() {
        return orderRepository.findAll();
    }

    // 3. Status Lookup for React Frontend (The method you were looking for!)
    @GetMapping("/status/{orderNumber}")
    public String getOrderStatus(@PathVariable String orderNumber) {
        Order order = orderRepository.findByOrderNumber(orderNumber);
        
        if (order != null) {
            return order.getStatus(); // This will return "PENDING", "SUCCESS", or "FAILED"
        }
        
        return "NOT_FOUND";
    }
}