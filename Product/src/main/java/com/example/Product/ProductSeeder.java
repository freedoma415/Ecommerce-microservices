package com.example.Product; // Ensure this matches your project's base package!

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class ProductSeeder implements CommandLineRunner {

    @Autowired
    private ProductRepository repository;

    @Override
    public void run(String... args) throws Exception {
        // Only add products if the database is currently empty
        if (repository.count() == 0) {
            
            // 🚨 Using setters to match your exact Product.java structure
            Product p1 = new Product();
            p1.setProductId("lap-mac-m4");
            p1.setName("MacBook Pro M4");
            p1.setPrice(1999.99);
            p1.setStock(0);

            Product p2 = new Product();
            p2.setProductId("phone-ip16");
            p2.setName("iPhone 16 Pro");
            p2.setPrice(999.99);
            p2.setStock(0);

            Product p3 = new Product();
            p3.setProductId("book-dune");
            p3.setName("Dune (Paperback)");
            p3.setPrice(14.99);
            p3.setStock(0);
            
            repository.saveAll(List.of(p1, p2, p3));
            
            System.out.println("✅ [PRODUCT SERVICE] Successfully pre-loaded catalog data!");
        }
    }
}