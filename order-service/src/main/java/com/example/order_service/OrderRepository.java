package com.example.order_service;

import org.springframework.data.jpa.repository.JpaRepository;


public interface OrderRepository extends JpaRepository<Order, Long> {

    Order findByOrderNumber(String orderNumber);

    boolean existsByOrderNumber(String orderNumber);
}
