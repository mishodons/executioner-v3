import pytest
from core.exceptions import RiskValidationError
from core.models import TradeSide
from engine.position_sizer import compute_position_size, compute_tp_levels


class TestComputePositionSize:
    def test_basic_short(self):
        size = compute_position_size(100.0, 100.0, 100.5, min_size=0, size_increment=0)
        assert size == pytest.approx(200.0)

    def test_basic_long(self):
        size = compute_position_size(50.0, 2000.0, 1990.0, min_size=0, size_increment=0)
        assert size == pytest.approx(5.0)

    def test_rounds_down_to_increment(self):
        size = compute_position_size(
            100.0, 1000.0, 1000 - 810.36,
            min_size=0, size_increment=0.001,
        )
        assert size <= 0.1234

    def test_zero_stop_distance_raises(self):
        with pytest.raises(RiskValidationError, match="zero"):
            compute_position_size(100.0, 100.0, 100.0)

    def test_below_min_size_raises(self):
        with pytest.raises(RiskValidationError, match="minimum"):
            compute_position_size(1.0, 100.0, 50.0, min_size=1.0, size_increment=0.001)

    def test_larger_wick_gives_smaller_size(self):
        small_wick = compute_position_size(100.0, 100.0, 100.1, min_size=0, size_increment=0)
        large_wick = compute_position_size(100.0, 100.0, 101.0, min_size=0, size_increment=0)
        assert small_wick > large_wick


class TestComputeTpLevels:
    def test_short_tp_levels_below_entry(self):
        tp = compute_tp_levels(TradeSide.SHORT, 100.0, 101.0, 100.0, size_increment=1.0)
        assert tp.tp1_price == pytest.approx(97.0)
        assert tp.tp2_price == pytest.approx(95.0)
        assert tp.tp3_price == pytest.approx(90.0)

    def test_long_tp_levels_above_entry(self):
        tp = compute_tp_levels(TradeSide.LONG, 100.0, 99.0, 100.0, size_increment=1.0)
        assert tp.tp1_price == pytest.approx(103.0)
        assert tp.tp2_price == pytest.approx(105.0)
        assert tp.tp3_price == pytest.approx(110.0)

    def test_sizes_sum_to_position_size(self):
        tp = compute_tp_levels(TradeSide.LONG, 100.0, 99.0, 30.0, size_increment=1.0)
        assert tp.tp1_size + tp.tp2_size + tp.tp3_size == pytest.approx(30.0)

    def test_tp3_gets_remainder(self):
        tp = compute_tp_levels(TradeSide.SHORT, 100.0, 101.0, 10.0, size_increment=1.0)
        assert tp.tp1_size == 3.0
        assert tp.tp2_size == 3.0
        assert tp.tp3_size == 4.0

    def test_string_side_accepted(self):
        tp = compute_tp_levels("short", 100.0, 101.0, 10.0, size_increment=1.0)
        assert tp.tp1_price < 100.0
