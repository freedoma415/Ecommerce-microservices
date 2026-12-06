package com.example.InventoryService;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "inventory_item")
public class InventoryItem {
    
    @Id
    @Column(name = "product_id")
    private String productId;
    
    @Column(name = "stock")
    private int stock;

    public InventoryItem() {}

    public InventoryItem(String productId, int stock) {
        this.productId = productId;
        this.stock = stock;
    }

    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }

    public int getStock() { return stock; }
    public void setStock(int stock) { this.stock = stock; }
}