package com.example.InventoryService;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;

@Entity
public class InventoryItem {

    @Id
    private String productId;

    private String productName;

    private int stock;

    private int soldCount = 0;

    private int restockedCount = 0;

    public InventoryItem() {
    }

    public InventoryItem(String productId, int stock) {
        this.productId = productId;
        this.stock = stock;
    }

    public InventoryItem(String productId, String productName, int stock) {
        this.productId = productId;
        this.productName = productName;
        this.stock = stock;
    }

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

    public int getStock() {
        return stock;
    }

    public void setStock(int stock) {
        this.stock = stock;
    }

    public int getSoldCount() {
        return soldCount;
    }

    public void setSoldCount(int soldCount) {
        this.soldCount = soldCount;
    }

    public int getRestockedCount() {
        return restockedCount;
    }

    public void setRestockedCount(int restockedCount) {
        this.restockedCount = restockedCount;
    }
}