package com.example.Cart;

import java.util.ArrayList;
import java.util.List;

import org.springframework.data.annotation.Id;
import org.springframework.data.redis.core.RedisHash;

// @RedisHash tells Spring to save this object directly into Redis cache!
@RedisHash("Cart")
public class Cart {

    @Id
    private String username; // The unique key for each user's cart
    
    private List<CartItem> items;

    public Cart() {
        this.items = new ArrayList<>();
    }

    public Cart(String username) {
        this.username = username;
        this.items = new ArrayList<>();
    }

    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }

    public List<CartItem> getItems() { return items; }
    public void setItems(List<CartItem> items) { this.items = items; }
}