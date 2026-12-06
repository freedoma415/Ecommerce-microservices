package com.example.Cart;

import org.springframework.data.repository.CrudRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface CartRepository extends CrudRepository<Cart, String> {
    // Spring Data Redis will automatically implement all the save/find logic for us!
}