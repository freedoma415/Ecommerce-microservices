package com.example.order_service;

import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SagaCompensationListener {

    @Autowired
    private OrderRepository orderRepository;

    /**
     * This listener waits for the PaymentService to finish.
     * When it receives the 'payment-result-topic' message, it updates 
     * the MySQL database to move the order from PENDING to SUCCESS/FAILED.
     */
    @KafkaListener(topics = "payment-result-topic", groupId = "order-saga-group")
    @Transactional
    public void handlePaymentResult(Map<String, Object> paymentResult) {
        
        // 1. Extract data from the incoming Kafka Map
        String orderNumber = (String) paymentResult.get("orderId");
        String status = (paymentResult.get("status") != null) ? paymentResult.get("status").toString() : "FAILED";
        String productId = (String) paymentResult.get("productId");

        System.out.println("🎧 [SAGA] Received result for Order: " + orderNumber + " Status: " + status);

        // 2. Locate the order in MySQL
        Order existingOrder = orderRepository.findByOrderNumber(orderNumber);
        
        if (existingOrder != null) {
            // 3. Update status (Single Source of Truth)
            existingOrder.setStatus(status);
            orderRepository.save(existingOrder);
            
            System.out.println("💾 [DB] MySQL Updated: Order " + orderNumber + " is now " + status);
        } else {
            System.err.println("⚠️ [SAGA] CRITICAL: Order " + orderNumber + " not found in database.");
        }

        // 4. Log final outcome
        if ("SUCCESS".equalsIgnoreCase(status)) {
            System.out.println("🎉 [SAGA] Order " + orderNumber + " completed successfully for product " + productId);
        } else {
            System.out.println("🚨 [SAGA] Order " + orderNumber + " FAILED. Compensation logic required.");
        }
    }
}