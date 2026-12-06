package com.example.Cart;

import java.util.Optional;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/cart")
public class CartController {

    @Autowired
    private CartRepository cartRepository;

    @GetMapping("/{username}")
    public Cart getCart(@PathVariable String username) {
        // Find the cart in Redis. If it doesn't exist, create a new empty one!
        return cartRepository.findById(username).orElse(new Cart(username));
    }

    @PostMapping("/{username}/add")
    public Cart addToCart(@PathVariable String username, @RequestBody CartItem newItem) {
        Cart cart = cartRepository.findById(username).orElse(new Cart(username));
        
        // Check if the item is already in the cart
        Optional<CartItem> existingItem = cart.getItems().stream()
            .filter(item -> item.getProductId().equals(newItem.getProductId()))
            .findFirst();

        if (existingItem.isPresent()) {
            // Increase the quantity of the existing item
            existingItem.get().setQuantity(existingItem.get().getQuantity() + newItem.getQuantity());
        } else {
            // Add the brand new item to the cart
            cart.getItems().add(newItem);
        }

        // Save back to Redis cache!
        return cartRepository.save(cart);
    }

    @PostMapping("/{username}/clear")
    public void clearCart(@PathVariable String username) {
        cartRepository.deleteById(username);
    }
}