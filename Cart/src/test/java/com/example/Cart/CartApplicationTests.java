package com.example.Cart;

import static org.assertj.core.api.Assertions.assertThat;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest
class CartApplicationTests {

    @Autowired
    private CartController cartController;

    @Test
    void contextLoads() {
        // This simple test verifies that the Controller was injected successfully
        assertThat(cartController).isNotNull();
    }
    
    @Test
    void testAddToCart() {
        CartItem item = new CartItem("test-id", "Test Item", 10.0, 1);
        Cart cart = cartController.addToCart("testUser", item);
        
        assertThat(cart.getItems()).hasSize(1);
        assertThat(cart.getItems().get(0).getName()).isEqualTo("Test Item");
    }
}