import axios from 'axios';

// This URL must match your Spring Boot @RequestMapping
const API_URL = "http://localhost:8080/api/cart";

class CartService {
    getCartItems() {
        return axios.get(API_URL);
    }

    addToCart(cartItem) {
        return axios.post(`${API_URL}/add`, cartItem);
    }

    removeFromCart(id) {
        return axios.delete(`${API_URL}/${id}`);
    }
}

export default new CartService();