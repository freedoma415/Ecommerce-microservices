package com.example.NotificationService;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Service;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.core.type.TypeReference;

import java.time.LocalDateTime;
import java.util.Map;

@Service
public class NotificationListener {

    @Autowired
    private NotificationRepository repository; // Assumes your repository is named this

    // Add ObjectMapper to parse the Kafka JSON string
    private final ObjectMapper objectMapper = new ObjectMapper();

    @KafkaListener(topics = "order-topic", groupId = "notification-group")
    public void processOrderNotification(String messageString) {
        try {
            // 1. Convert the incoming JSON String to a Map
            Map<String, Object> incomingMessage = objectMapper.readValue(
                messageString,
                new TypeReference<Map<String, Object>>() {}
            );

            // 2. Extract specific fields
            String orderId = (String) incomingMessage.get("orderId");
            String productId = (String) incomingMessage.get("productId");
            
            // 3. Format a clean, human-readable message
            String cleanMessage = "Order received and is processing for Order ID: " + orderId;
            String status = "PENDING"; // Default status for new orders

            System.out.println("🔔 [NOTIFICATION SERVICE] " + cleanMessage + " | Product: " + productId + " | Status: " + status);

            // 4. Save the cleanly parsed data to MySQL
            NotificationLog log = new NotificationLog();
            log.setMessage(cleanMessage);
            log.setProductId(productId);
            log.setStatus(status);
            log.setSentAt(LocalDateTime.now());
            
            repository.save(log);
            System.out.println("✅ Audit Log saved to MySQL Database!");

        } catch (Exception e) {
            System.err.println("❌ Failed to process notification: " + e.getMessage());
        }
    }
}