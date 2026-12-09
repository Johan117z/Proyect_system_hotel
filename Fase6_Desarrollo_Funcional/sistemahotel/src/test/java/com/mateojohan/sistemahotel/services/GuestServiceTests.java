package com.mateojohan.sistemahotel.services;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Optional;

import org.junit.jupiter.api.Test;

import com.mateojohan.sistemahotel.dto.GuestRequestDTO;
import com.mateojohan.sistemahotel.exceptions.BusinessRuleException;
import com.mateojohan.sistemahotel.models.Guest;
import com.mateojohan.sistemahotel.repositories.GuestRepository;
import com.mateojohan.sistemahotel.repositories.InvoiceRepository;
import com.mateojohan.sistemahotel.repositories.ReservationRepository;

/** HU-05 / RN-03: registro con un documento que ya está en la base. No necesita MySQL. */
class GuestServiceTests {

    private final GuestRepository guests = mock(GuestRepository.class);
    private final GuestService service = new GuestService(guests, mock(ReservationRepository.class),
            mock(InvoiceRepository.class));
    private final GuestRequestDTO request =
            new GuestRequestDTO("1075000000", "Ana Ruiz", "ana@correo.com", "3001234567");

    private Guest stored() {
        Guest guest = new Guest("1075000000", "Ana R.", "vieja@correo.com", "3000000000");
        when(guests.existsByDocument("1075000000")).thenReturn(true);
        when(guests.findForUpdate("1075000000")).thenReturn(Optional.of(guest));
        return guest;
    }

    @Test
    void registeringAnInactiveGuestReactivatesItWithTheNewData() {
        Guest guest = stored();
        guest.deactivate();

        service.create(request);

        assertThat(guest.getActive()).isTrue();
        assertThat(guest.getFullName()).isEqualTo("Ana Ruiz");
        assertThat(guest.getEmail()).isEqualTo("ana@correo.com");
        assertThat(guest.getPhone()).isEqualTo("3001234567");
        verify(guests, never()).save(any());
    }

    @Test
    void registeringAnActiveGuestIsStillRejected() {
        Guest guest = stored();

        assertThatThrownBy(() -> service.create(request)).isInstanceOf(BusinessRuleException.class);
        assertThat(guest.getFullName()).isEqualTo("Ana R.");
    }
}
