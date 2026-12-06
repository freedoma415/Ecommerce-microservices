package com.example.Product;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import jakarta.annotation.PostConstruct;

import java.util.List;

@RestController
@RequestMapping("/api/products")
public class ProductController {

    @Autowired
    private ProductRepository productRepository;

    // React calls this when the page first loads
    @GetMapping
    public List<Product> getAllProducts() {
        return productRepository.findAll();
    }
@PostConstruct
    public void seedProducts() {
        // 🚨 REMOVE the 'if' statement and force a database wipe!
        System.out.println("🧹 Clearing old products...");
        productRepository.deleteAll();

        System.out.println("🌱 Seeding Complete Product Catalog...");
        
        // Laptops & Phones
        productRepository.save(new Product(null, "lap-mac-m4", "MacBook Pro M4", 1999.99, 100));
        productRepository.save(new Product(null, "lap-dell-xps", "Dell XPS 15", 1599.99, 50));
        productRepository.save(new Product(null, "lap-hp-spec", "HP Spectre x360", 1499.99, 45));
        productRepository.save(new Product(null, "phone-s24", "Samsung Galaxy S24", 899.99, 200));
        productRepository.save(new Product(null, "phone-ip16", "iPhone 16 Pro", 999.99, 150));
        productRepository.save(new Product(null, "phone-pix9", "Google Pixel 9", 799.99, 6000));

        // Premium Audio
        productRepository.save(new Product(null, "aud-sony-xm5", "Sony WH-1000XM5", 398.00, 25));
        productRepository.save(new Product(null, "aud-ap-pro2", "AirPods Pro (2nd Gen)", 249.00, 50));

        // Developer Accessories
        productRepository.save(new Product(null, "acc-key-k2", "Keychron K2 Keyboard", 99.00, 40));
        productRepository.save(new Product(null, "acc-logi-mx", "Logitech MX Master 3S", 99.99, 60));
        productRepository.save(new Product(null, "mon-sam-g9", "Samsung 49\" Odyssey", 1299.99, 5));

        // Books & Gear
        productRepository.save(new Product(null, "book-clean-code", "Clean Code", 45.00, 100));
        productRepository.save(new Product(null, "book-pragmatic", "The Pragmatic Programmer", 48.00, 85));
        productRepository.save(new Product(null, "book-atomic", "Atomic Habits", 22.00, 200));
        productRepository.save(new Product(null, "book-dune", "Dune", 18.00, 150));
        productRepository.save(new Product(null, "book-project", "The Phoenix Project", 25.00, 90));
        productRepository.save(new Product(null, "gear-peak-bp", "Peak Design Backpack", 279.00, 15));
        
        System.out.println("✅ Seeding complete! Added 17 products to the database.");
    }
}