package com.mateojohan.sistemahotel;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;

import com.mateojohan.sistemahotel.security.UserAccounts;

/** Los errores del cliente responden con su código, no como fallo del servidor (500). */
@SpringBootTest
@AutoConfigureMockMvc
class ErrorResponseTests {

    @Autowired
    private MockMvc mvc;

    @Test
    void aMethodThatTheRouteDoesNotHaveAnswers405() throws Exception {
        var response = mvc.perform(put("/api/reservations").with(user("admin").roles(UserAccounts.ADMIN)))
                .andReturn().getResponse();

        assertThat(response.getStatus()).isEqualTo(405);
        assertThat(response.getContentAsString()).contains("METHOD_NOT_ALLOWED");
    }

    @Test
    void aBodyThatIsNotJsonAnswers415() throws Exception {
        var response = mvc.perform(post("/api/guests").with(user("admin").roles(UserAccounts.ADMIN))
                .contentType("text/plain").content("hola")).andReturn().getResponse();

        assertThat(response.getStatus()).isEqualTo(415);
        assertThat(response.getContentAsString()).contains("UNSUPPORTED_MEDIA_TYPE");
    }
}
