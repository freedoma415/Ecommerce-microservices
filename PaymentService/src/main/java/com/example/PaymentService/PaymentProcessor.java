package com.example.PaymentService;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.core.type.TypeReference;

import java.util.HashMap;
import java.util.Map;

@Service
public class PaymentProcessor {

    @Autowired
    private KafkaTemplate<String, Object> kafkaTemplate;

    // Add ObjectMapper to handle JSON parsing
    private final ObjectMapper objectMapper = new ObjectMapper();

    private static final String APPROVED_CARD = "1111222233334444";

    // 🚨 Change the parameter to String, then parse it manually
    @KafkaListener(topics = "order-topic", groupId = "payment-group")
    public void processPayment(String messageString) {
        try {
            // 0. Convert the incoming JSON String to a Map
            Map<String, Object> incomingMessage = objectMapper.readValue(
                messageString, 
                new TypeReference<Map<String, Object>>() {}
            );

            // 1. Extract fields directly from the Map
            String orderId = (String) incomingMessage.get("orderId");
            String productCode = (String) incomingMessage.get("productId");
            String cardNumber = (String) incomingMessage.get("cardNumber");

            System.out.println("💳 [PAYMENT] Processing order " + orderId + " for: " + productCode);
            Thread.sleep(2000); 

            // 2. Prepare the result
            Map<String, Object> paymentResult = new HashMap<>();
            paymentResult.put("orderId", orderId);
            paymentResult.put("productId", productCode);

            // 3. Validation logic
            if (APPROVED_CARD.equals(cardNumber)) {
                System.out.println("✅ Payment APPROVED!");
                paymentResult.put("status", "SUCCESS");
            } else {
                System.out.println("❌ Payment DECLINED! (Card: " + cardNumber + ")");
                paymentResult.put("status", "FAILED");
            }
            
            // 4. Send back to the saga compensation topic
            kafkaTemplate.send("payment-result-topic", orderId, paymentResult);

        } catch (Exception e) {
            System.err.println("Failed to process payment message: " + e.getMessage());
        }
    }
}