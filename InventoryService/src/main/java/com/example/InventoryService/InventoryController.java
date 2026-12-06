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

    @PostMapping("/deduct")
    @Transactional
    public boolean checkAndDeductStock(@RequestBody StockRequest request) {
        
        InventoryItem item = repository.findById(request.getProductId())
                                       .orElse(new InventoryItem(request.getProductId(), 0));
        
        if (item.getStock() >= request.getQuantity()) {
            item.setStock(item.getStock() - request.getQuantity());
            repository.save(item);
            
            // Broadcast to Kafka!
            String message = request.getProductId() + ":" + item.getStock();
            kafkaTemplate.send("inventory-sync-topic", message);
            System.out.println("📢 [KAFKA] Broadcasted stock update: " + message);
            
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
        private int quantity;
        
        public String getProductId() { return productId; }
        public void setProductId(String productId) { this.productId = productId; }
        
        public int getQuantity() { return quantity; }
        public void setQuantity(int quantity) { this.quantity = quantity; }
    }

    @PostMapping("/add")
    @Transactional
    public InventoryItem addStock(@RequestBody StockRequest request) {
        InventoryItem item = repository.findById(request.getProductId())
                                    .orElse(new InventoryItem(request.getProductId(), 0));
        
        item.setStock(item.getStock() + request.getQuantity());
        return repository.save(item);
    }
}