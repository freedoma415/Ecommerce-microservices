package com.example.InventoryService;

import java.util.List;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/inventory")
// 🚨 DELETED: @CrossOrigin - The API Gateway handles CORS now!
public class InventoryController {

    @Autowired
    private InventoryRepository repository;

    @Autowired
    private KafkaTemplate<String, String> kafkaTemplate;

    // Helper: find an existing inventory row by productId or by productName
    // (case-insensitive)
    // so we always update the existing stock row instead of creating a duplicate
    // row
    private InventoryItem findExistingItem(String productId, String productName) {
        if (productId != null && !productId.isBlank()) {
            InventoryItem byId = repository.findById(productId).orElse(null);
            if (byId != null) {
                return byId;
            }
        }
        if (productName != null && !productName.isBlank()) {
            return repository.findAll().stream()
                    .filter(it -> it.getProductName() != null
                            && it.getProductName().trim().equalsIgnoreCase(productName.trim()))
                    .findFirst()
                    .orElse(null);
        }
        return null;
    }

    @PostMapping("/deduct")
    @Transactional
    public boolean checkAndDeductStock(@RequestBody StockRequest request) {

        InventoryItem item = findExistingItem(request.getProductId(), request.getProductName());
        if (item == null) {
            return false;
        }

        if (request.getProductName() != null && !request.getProductName().isBlank()) {
            item.setProductName(request.getProductName());
        }

        if (item.getStock() >= request.getQuantity()) {
            item.setStock(item.getStock() - request.getQuantity());
            item.setSoldCount(item.getSoldCount() + request.getQuantity());
            repository.save(item);

            // Broadcast to Kafka (safe fallback if Kafka is offline)
            try {
                String message = request.getProductId() + ":" + item.getStock();
                kafkaTemplate.send("inventory-sync-topic", message);
                System.out.println("📢 [KAFKA] Broadcasted stock update: " + message);
            } catch (Exception e) {
                System.out.println("ℹ️ [INVENTORY] Offline mode (Kafka skipped).");
            }

            System.out.println("🧾 [INVENTORY] Sold " + request.getQuantity() + " of "
                    + item.getProductName() + " | In Stock: " + item.getStock()
                    + " | Total Sold: " + item.getSoldCount()
                    + " | Total Restocked: " + item.getRestockedCount());

            return true;
        }
        return false;
    }

    // Helper endpoint to check all current inventory
    @GetMapping("/all")
    public List<InventoryItem> getAllInventory() {
        return repository.findAll();
    }

    public static class StockRequest {
        private String productId;
        private String productName;
        private int quantity;

        public String getProductId() {
            return productId;
        }

        public void setProductId(String productId) {
            this.productId = productId;
        }

        public String getProductName() {
            return productName;
        }

        public void setProductName(String productName) {
            this.productName = productName;
        }

        public int getQuantity() {
            return quantity;
        }

        public void setQuantity(int quantity) {
            this.quantity = quantity;
        }
    }

    @PostMapping("/add")
    @Transactional
    public InventoryItem addStock(@RequestBody StockRequest request) {
        InventoryItem item = findExistingItem(request.getProductId(), request.getProductName());
        if (item == null) {
            item = new InventoryItem(request.getProductId(), request.getProductName(), 0);
        } else if (request.getProductName() != null && !request.getProductName().isBlank()) {
            item.setProductName(request.getProductName());
        }

        item.setStock(item.getStock() + request.getQuantity());
        if (request.getQuantity() > 0) {
            item.setRestockedCount(item.getRestockedCount() + request.getQuantity());
        }
        InventoryItem saved = repository.save(item);
        System.out.println("📦 [INVENTORY] Restocked +" + request.getQuantity() + " of "
                + saved.getProductName() + " | In Stock: " + saved.getStock()
                + " | Total Sold: " + saved.getSoldCount()
                + " | Total Restocked: " + saved.getRestockedCount());
        return saved;
    }
}