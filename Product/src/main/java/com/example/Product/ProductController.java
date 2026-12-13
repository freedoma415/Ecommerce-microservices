package com.example.Product; // Adjust if your base package name is different

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Optional;

@RestController
@RequestMapping("/api/products")
public class ProductController {

    @Autowired
    private ProductRepository repository;

    // Generate a consistent, deterministic productId from the product name
    private String toConsistentProductId(String name) {
        if (name == null || name.isBlank()) {
            return "item-" + System.currentTimeMillis();
        }
        String slug = name.trim().toLowerCase().replaceAll("[^a-z0-9]+", "-").replaceAll("^-|-$", "");
        return slug.isEmpty() ? "item-" + System.currentTimeMillis() : slug;
    }

    // Helper: matches either String productId (from UI/Inventory) or numeric Long
    // database ID
    private Optional<Product> findByProductIdOrId(String key) {
        Optional<Product> byProductId = repository.findAll().stream()
                .filter(p -> key.equals(p.getProductId()))
                .findFirst();
        if (byProductId.isPresent()) {
            return byProductId;
        }
        try {
            return repository.findById(Long.parseLong(key));
        } catch (NumberFormatException e) {
            return Optional.empty();
        }
    }

    // GET ALL: Fetch all products for the UI list
    @GetMapping
    public List<Product> getAllProducts() {
        return repository.findAll();
    }

    // ADD (POST): Manually add a new item from the UI (enforces 1 consistent
    // productId per product name)
    @PostMapping
    public ResponseEntity<Product> addProduct(@RequestBody Product product) {
        if (product.getName() != null && !product.getName().isBlank()) {
            Optional<Product> existingByName = repository.findAll().stream()
                    .filter(p -> p.getName() != null
                            && p.getName().trim().equalsIgnoreCase(product.getName().trim()))
                    .findFirst();
            if (existingByName.isPresent()) {
                Product existing = existingByName.get();
                existing.setPrice(product.getPrice());
                return ResponseEntity.ok(repository.save(existing));
            }
        }

        // Always assign a consistent productId based on the product name
        product.setProductId(toConsistentProductId(product.getName()));
        Product saved = repository.save(product);
        return ResponseEntity.ok(saved);
    }

    // UPDATE (PUT): Edit an existing product's name, category, or price
    @PutMapping("/{productId}")
    public ResponseEntity<Product> updateProduct(
            @PathVariable String productId,
            @RequestBody Product updatedData) {

        return findByProductIdOrId(productId)
                .map(existing -> {
                    if (updatedData.getName() != null) {
                        existing.setName(updatedData.getName());
                    }
                    existing.setPrice(updatedData.getPrice());
                    // Uncomment if your Product entity has a 'category' field:
                    // if (updatedData.getCategory() != null)
                    // existing.setCategory(updatedData.getCategory());
                    return ResponseEntity.ok(repository.save(existing));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    // DELETE ONE: Remove a single item from the catalog
    @DeleteMapping("/{productId}")
    public ResponseEntity<Void> deleteProduct(@PathVariable String productId) {
        return findByProductIdOrId(productId)
                .map(existing -> {
                    repository.delete(existing);
                    return ResponseEntity.noContent().<Void>build();
                })
                .orElse(ResponseEntity.notFound().build());
    }
}