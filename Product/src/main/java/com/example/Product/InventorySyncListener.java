package com.example.Product;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.Map;

@Service
public class InventorySyncListener {

    @Autowired
    private ProductRepository productRepository;

    @KafkaListener(topics = "order-topic", groupId = "product-group")
    @Transactional
    public void listenForStockUpdates(Map<String, Object> messageData) {
        
        System.out.println("🎧 [KAFKA] Product Service received: " + messageData);

        try {
            String productId = String.valueOf(messageData.get("productId"));
            
            // 🚨 DEBUG: Print the exact type of the object
            Object q = messageData.get("quantity");
            System.out.println("DEBUG: Quantity object is: " + q + " | Type: " + (q != null ? q.getClass().getName() : "NULL"));

            if (q == null) {
                // If it's null, we look for "stock" just in case the key is mismatched
                q = messageData.get("stock");
            }
            
            int quantityToDeduct = Integer.parseInt(String.valueOf(q).trim());

            productRepository.findByProductId(productId).ifPresentOrElse(product -> {
                if (product.getStock() >= quantityToDeduct) {
                    product.setStock(product.getStock() - quantityToDeduct);
                    productRepository.save(product);
                    System.out.println("✅ [DB] Inventory updated. New stock for " + productId + ": " + product.getStock());
                } else {
                    System.err.println("❌ [DB] Insufficient stock for: " + productId);
                }
            }, () -> System.err.println("⚠️ [DB] Product not found: " + productId));
            
        } catch (Exception e) {
            System.err.println("❌ [KAFKA] Error processing inventory: " + e.getMessage());
            e.printStackTrace(); // This will tell us the exact line number!
        }
    }
}