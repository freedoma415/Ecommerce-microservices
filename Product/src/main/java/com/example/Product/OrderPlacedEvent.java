package com.example.Product;

public class OrderPlacedEvent {
    private String orderNumber;
    private String productId;
    private int quantity;

    // Must have a default constructor for JSON deserialization!
    public OrderPlacedEvent() {}

    public OrderPlacedEvent(String orderNumber, String productId, int quantity) {
        this.orderNumber = orderNumber;
        this.productId = productId;
        this.quantity = quantity;
    }

    public String getOrderNumber() { return orderNumber; }
    public void setOrderNumber(String orderNumber) { this.orderNumber = orderNumber; }
    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }
    public int getQuantity() { return quantity; }
    public void setQuantity(int quantity) { this.quantity = quantity; }
}