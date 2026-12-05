package com.mycompany.system_hotel;

import java.math.BigDecimal;

/**
 * Suite: suma un cargo fijo por estadía (rooms.extra_service_fee en la BD).
 */
public class SuiteRoom extends Room {

    private BigDecimal extraServiceFee;

    public SuiteRoom(int number, int capacity, BigDecimal pricePerNight, BigDecimal extraServiceFee) {
        super(number, capacity, pricePerNight);
        setExtraServiceFee(extraServiceFee);
    }

    public final void setExtraServiceFee(BigDecimal extraServiceFee) {
        if (extraServiceFee == null || extraServiceFee.signum() < 0) {
            throw new IllegalArgumentException("El cargo extra de la suite no puede ser negativo.");
        }
        if (extraServiceFee.compareTo(MAX_AMOUNT) > 0) {
            throw new IllegalArgumentException("El cargo extra de la suite no puede superar "
                    + ConsoleUtils.formatCop(MAX_AMOUNT) + ".");
        }
        if (hasExtraDecimals(extraServiceFee)) {
            throw new IllegalArgumentException("El cargo extra de la suite admite máximo dos decimales.");
        }
        this.extraServiceFee = extraServiceFee;
    }

    @Override
    public RoomType getType() {
        return RoomType.SUITE;
    }

    @Override
    public BigDecimal getExtraServiceFee() {
        return extraServiceFee;
    }
}
